/**
 * HeaderSwitcher - background rule engine.
 *
 * Turns the stored profiles into declarativeNetRequest rules and keeps the
 * toolbar badge in sync. Written for Safari first: every rule gets explicit
 * resourceTypes, tab-scoped rules are never emitted, and a rejected rule falls
 * back to a one-by-one install so a single bad row cannot empty the rule set.
 */

const STORE_KEY = "headerswitcher:state";

// Safari exposes the promise-based API as browser.*; older builds have no
// chrome.* alias, so mirror it once before anything else touches the API.
if (!globalThis.chrome && globalThis.browser) globalThis.chrome = globalThis.browser;

const RESOURCE_TYPES = [
    "main_frame",
    "sub_frame",
    "stylesheet",
    "script",
    "image",
    "font",
    "xmlhttprequest",
    "ping",
    "media",
    "websocket",
    "other",
];

const HEADER_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

// Toolbar icon: the brand tile (colour squircle + white SH), the same artwork
// as the app icon, in both states. Safari 26+ re-inks extension buttons as
// monochrome ink (alpha = 1 - luminance), so a hollow glyph-only variant just
// read as bare "SH" letters instead of the brand mark. ON and OFF now share one
// icon set; the badge count carries the live/idle state.
const ICONS_ON = {
    16: "icons/icon-16.png",
    32: "icons/icon-32.png",
    48: "icons/icon-48.png",
    128: "icons/icon-128.png",
};
const ICONS_OFF = ICONS_ON;

const UA = (globalThis.navigator && navigator.userAgent) || "";
const IS_SAFARI = /Safari\//.test(UA) && !/(Chrome|Chromium|CriOS|Edg|OPR|Firefox)\//.test(UA);

function log(...args) {
    console.log("[HeaderSwitcher]", ...args);
}

function warn(...args) {
    console.warn("[HeaderSwitcher]", ...args);
}

/* ------------------------------------------------------------------ */
/* state                                                              */
/* ------------------------------------------------------------------ */

function emptyState() {
    const profile = {
        id: "profile-1",
        name: "Default",
        color: "#4f46e5",
        paused: false,
        filters: [],
        request: [],
        response: [],
        redirects: [],
    };
    return {
        schema: 1,
        uiLang: "auto",
        activeProfileId: profile.id,
        profiles: [profile],
    };
}

async function readState() {
    const stored = await chrome.storage.local.get(STORE_KEY);
    const state = stored[STORE_KEY];
    if (!state || !Array.isArray(state.profiles) || state.profiles.length === 0) {
        return emptyState();
    }
    return state;
}

function activeProfile(state) {
    if (!state || !Array.isArray(state.profiles)) return null;
    return (
        state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || null
    );
}

/**
 * One global switch decides whether any rule applies. Older states kept the
 * flag per profile, so fall back to it when the root flag is missing.
 */
function isEnabled(state, profile) {
    if (typeof state.enabled === "boolean") return state.enabled;
    return !(profile && profile.paused);
}

/* ------------------------------------------------------------------ */
/* rule building                                                      */
/* ------------------------------------------------------------------ */

function escapeRegex(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * "https://a.com/*" -> "https://a\.com/.*"
 * With capture=true every wildcard becomes a group, so a redirect target can
 * reference it as \1, \2 ... ("(.*)" instead of ".*").
 */
function wildcardToRegex(pattern, capture) {
    return String(pattern)
        .split("*")
        .map(escapeRegex)
        .join(capture ? "(.*)" : ".*");
}

function enabledFilters(profile, mode) {
    return (profile.filters || []).filter(
        (f) => f && f.enabled !== false && String(f.value || "").trim().length > 0 && f.mode === mode
    );
}

/**
 * Builds the DNR condition common to every rule of a profile.
 * Exclude filters are exported separately because "allow" needs its own rule.
 */
function buildCondition(profile) {
    const includes = enabledFilters(profile, "include");
    const condition = {
        resourceTypes: RESOURCE_TYPES.slice(),
    };

    if (includes.length === 1) {
        condition.regexFilter = wildcardToRegex(includes[0].value.trim());
    } else if (includes.length > 1) {
        condition.regexFilter =
            "(?:" + includes.map((f) => `(?:${wildcardToRegex(f.value.trim())})`).join("|") + ")";
    } else {
        // One URL matcher only: urlFilter and regexFilter are mutually exclusive,
        // and redirect rules override regexFilter below.
        condition.regexFilter = ".*";
    }

    return condition;
}

function collectHeaders(rows, operation = "set") {
    const headers = [];
    for (const row of rows || []) {
        if (!row || row.enabled === false) continue;
        const name = String(row.name || "").trim();
        if (!name) continue;
        if (!HEADER_NAME_RE.test(name)) {
            warn(`skip header with invalid name: ${name}`);
            continue;
        }
        headers.push({ header: name, operation, value: String(row.value ?? "") });
    }
    return headers;
}

function buildProfileRules(profile, priority) {
    const condition = buildCondition(profile);
    const requestHeaders = collectHeaders(profile.request);
    const responseHeaders = collectHeaders(profile.response);
    const rules = [];

    if (requestHeaders.length || responseHeaders.length) {
        const action = { type: "modifyHeaders" };
        if (requestHeaders.length) action.requestHeaders = requestHeaders;
        if (responseHeaders.length) action.responseHeaders = responseHeaders;
        rules.push({ priority, action, condition: { ...condition } });
    }

    for (const row of profile.redirects || []) {
        if (!row || row.enabled === false) continue;
        const from = String(row.from || "").trim();
        const to = String(row.to || "").trim();
        if (!from || !to) continue;

        // Users write $1 like ModHeader does; DNR wants \1.
        const redirect = /\$\d/.test(to)
            ? { regexSubstitution: to.replace(/\$(\d)/g, "\\$1") }
            : { url: to };
        rules.push({
            priority,
            action: { type: "redirect", redirect },
            condition: { ...condition, regexFilter: wildcardToRegex(from, true) },
        });
    }

    // allow must outrank the header rules of the same profile, otherwise an
    // excluded site can still be modified on engines that do not define a tie.
    for (const filter of enabledFilters(profile, "exclude")) {
        rules.push({
            priority: priority + 1,
            action: { type: "allow" },
            condition: {
                regexFilter: wildcardToRegex(filter.value.trim()),
                resourceTypes: RESOURCE_TYPES.slice(),
            },
        });
    }

    return { rules };
}

function countRows(profile) {
    const on = (rows) => (rows || []).filter((r) => r && r.enabled !== false).length;
    return on(profile.request) + on(profile.response) + on(profile.redirects);
}

/* ------------------------------------------------------------------ */
/* installing                                                         */
/* ------------------------------------------------------------------ */

async function installRules(rules) {
    const dnr = chrome.declarativeNetRequest;

    let existing = [];
    try {
        existing = (await dnr.getDynamicRules()) || [];
    } catch (e) {
        warn("cannot read current rules:", e && e.message);
    }
    const removeRuleIds = existing.map((r) => r.id);

    try {
        await dnr.updateDynamicRules({ removeRuleIds, addRules: rules });
        log(`installed ${rules.length} rule(s)`);
        return true;
    } catch (e) {
        warn("batch install rejected:", (e && e.message) || e);
    }

    try {
        await dnr.updateDynamicRules({ removeRuleIds, addRules: [] });
    } catch {}

    let accepted = 0;
    for (const rule of rules) {
        try {
            await dnr.updateDynamicRules({ addRules: [rule] });
            accepted += 1;
        } catch (e) {
            warn(
                "rule rejected:",
                (e && e.message) || e,
                "payload:",
                JSON.stringify(rule)
            );
        }
    }
    log(`installed ${accepted}/${rules.length} rule(s) individually`);
    return accepted > 0;
}

/* ------------------------------------------------------------------ */
/* sync                                                               */
/* ------------------------------------------------------------------ */

let running = null;
let queued = false;

async function runSync() {
    const state = await readState();
    const profile = activeProfile(state);

    const rules = [];
    let activeCount = 0;
    let color = "#4f46e5";

    if (profile && isEnabled(state, profile)) {
        const built = buildProfileRules(profile, 1);
        rules.push(...built.rules);
        activeCount = countRows(profile);
        if (profile.color) color = profile.color;
        log(`profile "${profile.name}": ${rules.length} rule(s), ${activeCount} active row(s)`);
    } else if (profile) {
        log("globally disabled - clearing every rule");
    }

    rules.forEach((rule, i) => {
        rule.id = i + 1;
    });

    // Paint the toolbar first: if the DNR install below throws, the icon must
    // still tell the truth about what the user asked for.
    await updateToolbar(activeCount, color, state.uiLang);
    await installRules(rules);
}

async function updateToolbar(activeCount, color, uiLang) {
    const live = activeCount > 0;

    let iconSet = true;
    try {
        await chrome.action.setIcon({ path: live ? ICONS_ON : ICONS_OFF });
    } catch (e) {
        // Some Safari builds only accept the single-path form.
        try {
            await chrome.action.setIcon({
                path: live ? "icons/icon-32.png" : "icons/icon-32-off.png",
            });
        } catch (e2) {
            iconSet = false;
            warn("setIcon failed:", (e2 && e2.message) || e2);
        }
    }
    log(`toolbar icon -> ${live ? "solid (rules live)" : "hollow (idle)"}${iconSet ? "" : " [setIcon unsupported]"}`);

    try {
        await chrome.action.setBadgeText({ text: live ? String(activeCount) : "" });
        // Chromium honours the colour; Safari keeps the system tint (WebKit bug
        // 267662: the API exists but has no effect there).
        if (live) await chrome.action.setBadgeBackgroundColor({ color });
    } catch (e) {
        warn("badge update failed:", (e && e.message) || e);
    }

    try {
        const zh =
            uiLang === "zh" ||
            (uiLang !== "en" && /^zh/i.test((globalThis.navigator && navigator.language) || ""));
        const title = live
            ? zh
                ? `HeaderSwitcher · ${activeCount} 条规则生效`
                : `HeaderSwitcher · ${activeCount} rule(s) active`
            : zh
              ? "HeaderSwitcher · 未生效（已禁用或无规则）"
              : "HeaderSwitcher · inactive";
        await chrome.action.setTitle({ title });
    } catch (e) {
        /* tooltip is a nicety, never fatal */
    }
}

function sync(reason) {
    if (running) {
        queued = true;
        log(`sync(${reason}) queued behind running pass`);
        return running;
    }

    log(`sync(${reason}) start`);
    running = (async () => {
        try {
            do {
                queued = false;
                await runSync();
            } while (queued);
        } catch (e) {
            warn("sync failed:", e && e.stack ? e.stack : e);
        } finally {
            running = null;
        }
    })();

    return running;
}

/* ------------------------------------------------------------------ */
/* wiring                                                             */
/* ------------------------------------------------------------------ */

if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener((details) => sync(`installed:${details.reason}`));
}

if (chrome.runtime && chrome.runtime.onStartup) {
    chrome.runtime.onStartup.addListener(() => sync("startup"));
}

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[STORE_KEY]) sync("state-change");
});

log(`engine ready (${IS_SAFARI ? "Safari" : "Chromium"})`);
sync("boot");

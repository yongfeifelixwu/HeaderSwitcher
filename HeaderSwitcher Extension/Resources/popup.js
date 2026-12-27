/**
 * HeaderSwitcher - popup controller.
 *
 * Everything is rendered from a single state object that lives in
 * storage.local under "headerswitcher:state". No frameworks, no inline HTML for
 * user data (rows are built with createElement so header values can't inject).
 */

const STORE_KEY = "headerswitcher:state";

if (!globalThis.chrome && globalThis.browser) globalThis.chrome = globalThis.browser;

let state = null;
let lang = "en";
let tab = "request";
let saveTimer = null;
let toastTimer = null;
let renaming = false;
let pendingRender = false;

const $ = (id) => document.getElementById(id);
const uid = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
const tr = (key, vars) => t(lang, key, vars);

/* ------------------------------------------------------------------ */
/* state                                                              */
/* ------------------------------------------------------------------ */

function newProfile(index) {
    return {
        id: uid("profile"),
        name: `Profile ${index}`,
        color: "#4f46e5",
        paused: false,
        filters: [],
        request: [{ id: uid("row"), enabled: true, name: "", value: "" }],
        response: [],
        redirects: [],
    };
}

function defaultState() {
    const profile = newProfile(1);
    return {
        schema: 1,
        uiLang: "auto",
        enabled: true,
        activeProfileId: profile.id,
        profiles: [profile],
    };
}

/** Older states stored the on/off flag per profile; lift it to the root. */
function migrate(state) {
    if (typeof state.enabled !== "boolean") {
        const active =
            state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
        state.enabled = !(active && active.paused);
    }
    for (const p of state.profiles) {
        if (p && typeof p === "object") delete p.paused;
    }
    return state;
}

async function load() {
    try {
        const stored = await chrome.storage.local.get(STORE_KEY);
        const saved = stored[STORE_KEY];
        if (saved && Array.isArray(saved.profiles) && saved.profiles.length) {
            state = migrate(saved);
        } else {
            state = defaultState();
            await persist(true);
        }
    } catch {
        state = defaultState();
    }

    lang = resolveLang(state.uiLang);
    if (!profile()) state.activeProfileId = state.profiles[0].id;
}

function profile() {
    if (!state) return null;
    return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || null;
}

async function persist(immediate = false) {
    clearTimeout(saveTimer);
    const write = () => {
        markOwnWrite();
        return chrome.storage.local
            .set({ [STORE_KEY]: state })
            .catch(() => toast(tr("error.storage")));
    };

    if (immediate) return write();
    saveTimer = setTimeout(write, 140);
}

/*
 * storage.onChanged fires for our own writes too. Without this guard the
 * listener re-renders the pane on every keystroke and the focused input is
 * replaced, which looks exactly like "the field loses focus while typing".
 */
const ownWrites = [];
const OWN_WRITE_LIMIT = 12;

function markOwnWrite() {
    try {
        ownWrites.push(JSON.stringify(state));
        if (ownWrites.length > OWN_WRITE_LIMIT) ownWrites.shift();
    } catch {
        /* unserializable state cannot be echoed back either */
    }
}

/** True while the user is inside a text field of the rule pane. */
function isEditing() {
    const el = document.activeElement;
    if (!el) return false;
    if (el.classList && el.classList.contains("field")) return true;
    return !!(el.closest && el.closest(".pane input, .pane select"));
}

function rowsOf(target, kind) {
    if (!target) return [];
    if (kind === "redirect") return target.redirects;
    if (kind === "filter") return target.filters;
    return target[kind];
}

function activeRowCount(target) {
    if (!target) return 0;
    const count = (rows) => (rows || []).filter((r) => r && r.enabled !== false).length;
    return count(target.request) + count(target.response) + count(target.redirects);
}

/* ------------------------------------------------------------------ */
/* rendering                                                          */
/* ------------------------------------------------------------------ */

function render() {
    const current = profile();
    pendingRender = false;

    document.documentElement.lang = lang === "zh" ? "zh-Hans" : "en";
    $("tagline").textContent = tr("tagline");

    document.querySelectorAll("#langSwitch button").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.lang === lang));
        btn.textContent = btn.dataset.lang === "zh" ? "中" : "EN";
        btn.title = tr(btn.dataset.lang === "zh" ? "lang.zh" : "lang.en");
    });

    renderProfileBar(current);
    renderTabs();
    renderPower();
    renderPane(current);
    renderStatus(current);

    $("exportBtn").textContent = tr("btn.export");
    $("importBtn").textContent = tr("btn.import");

    if (!$("confirmBar").hidden) renderConfirm(current);
}

function renderProfileBar(current) {
    const select = $("profileSelect");

    $("newProfile").title = tr("btn.newProfile");
    $("deleteProfile").title = tr("btn.deleteProfile");
    $("renameProfile").title = tr("btn.renameProfile");

    // The select is temporarily swapped for an input while renaming.
    if (!select) return;

    select.innerHTML = "";
    for (const item of state.profiles) {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = item.name;
        select.appendChild(option);
    }
    if (current) select.value = current.id;
}

function renderTabs() {
    document.querySelectorAll("#tabs button").forEach((btn) => {
        const kind = btn.dataset.tab;
        btn.textContent = tr(`tab.${kind}`);
        btn.setAttribute("aria-selected", String(kind === tab));
    });
}

function renderPower() {
    const btn = $("powerToggle");
    const on = state.enabled !== false;

    btn.setAttribute("aria-checked", String(on));
    $("powerLabel").textContent = on ? tr("power.on") : tr("power.off");
    btn.title = on ? tr("power.onHint") : tr("power.offHint");
    btn.disabled = !profile();

    document.body.classList.toggle("is-disabled", !on);
}

function renderStatus(current) {
    const node = $("status");

    if (state.enabled === false) {
        node.textContent = tr("status.disabled");
        node.classList.add("is-paused");
        return;
    }

    if (!current) {
        node.textContent = tr("status.idle");
        node.classList.remove("is-paused");
        return;
    }

    const n = activeRowCount(current);
    node.textContent = n > 0 ? tr("status.active", { n }) : tr("status.idle");
    node.classList.remove("is-paused");
}

function field(className, value, placeholder, onInput) {
    const input = document.createElement("input");
    input.className = `field ${className}`;
    input.type = "text";
    input.spellcheck = false;
    input.value = value || "";
    input.placeholder = placeholder;
    input.addEventListener("input", () => onInput(input.value));
    return input;
}

function renderPane(current) {
    const pane = $("pane");
    pane.innerHTML = "";
    $("addRow").textContent = tr("btn.add");

    if (!current) return;

    if (tab === "filter") {
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = tr("hint.filter");
        pane.appendChild(hint);
    }

    if (tab === "redirect") {
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = tr("hint.redirect");
        pane.appendChild(hint);
    }

    const rows = rowsOf(current, tab);
    if (!rows.length) {
        const empty = document.createElement("div");
        empty.className = "empty";
        empty.textContent = tr(`empty.${tab}`);
        pane.appendChild(empty);
        return;
    }

    rows.forEach((row, index) => pane.appendChild(buildRow(current, row, index, rows.length)));
}

function buildRow(current, row, index, total) {
    const wrap = document.createElement("div");
    wrap.className = "row" + (row.enabled === false ? " is-off" : "");

    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = row.enabled !== false;
    check.addEventListener("change", () => {
        row.enabled = check.checked;
        wrap.classList.toggle("is-off", !check.checked);
        renderStatus(current);
        persist();
    });
    wrap.appendChild(check);

    const commit = () => {
        persist();
        renderStatus(current);
    };

    if (tab === "filter") {
        const mode = document.createElement("select");
        mode.className = "field mode";
        for (const value of ["include", "exclude"]) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = tr(`mode.${value}`);
            mode.appendChild(option);
        }
        mode.value = row.mode === "exclude" ? "exclude" : "include";
        mode.addEventListener("change", () => {
            row.mode = mode.value;
            commit();
        });
        wrap.appendChild(mode);

        wrap.appendChild(
            field("pattern", row.value, tr("ph.filter"), (value) => {
                row.value = value;
                commit();
            })
        );
    } else if (tab === "redirect") {
        wrap.appendChild(
            field("name", row.from, tr("ph.from"), (value) => {
                row.from = value;
                commit();
            })
        );
        wrap.appendChild(
            field("value", row.to, tr("ph.to"), (value) => {
                row.to = value;
                commit();
            })
        );
    } else {
        wrap.appendChild(
            field("name", row.name, tr("ph.name"), (value) => {
                row.name = value;
                commit();
            })
        );
        wrap.appendChild(
            field("value", row.value, tr("ph.value"), (value) => {
                row.value = value;
                commit();
            })
        );
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "\u00d7";
    remove.title = tr("btn.remove");
    remove.addEventListener("click", () => {
        const list = rowsOf(current, tab);
        const at = list.indexOf(row);
        if (at >= 0) list.splice(at, 1);
        persist();
        render();
    });
    wrap.appendChild(remove);

    const inputs = wrap.querySelectorAll("input.field");
    const last = inputs[inputs.length - 1];
    if (last && index === total - 1) {
        last.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                addRow(true);
            }
        });
    }

    return wrap;
}

/* ------------------------------------------------------------------ */
/* actions                                                            */
/* ------------------------------------------------------------------ */

function addRow(focus = false) {
    const current = profile();
    if (!current) return;

    const list = rowsOf(current, tab);
    const row =
        tab === "redirect"
            ? { id: uid("row"), enabled: true, from: "", to: "" }
            : tab === "filter"
              ? { id: uid("row"), enabled: true, mode: "include", value: "" }
              : { id: uid("row"), enabled: true, name: "", value: "" };

    list.push(row);
    persist();
    render();

    if (focus) {
        const lastRow = $("pane").querySelector(".row:last-of-type");
        const input = lastRow && lastRow.querySelector("input.field");
        if (input) input.focus();
    }
}

function switchTab(next) {
    tab = next;
    render();
}

function setLanguage(next) {
    state.uiLang = next;
    lang = resolveLang(next);
    persist();
    render();
}

async function addProfile() {
    const fresh = newProfile(state.profiles.length + 1);
    state.profiles.push(fresh);
    state.activeProfileId = fresh.id;
    hideConfirm();
    await persist(true);
    render();
    toast(tr("toast.profile"));
}

/** Opens the inline confirmation bar - no native dialog inside a popup. */
function askDeleteProfile() {
    const current = profile();
    if (!current) return;
    renderConfirm(current);
    $("confirmBar").hidden = false;
}

function renderConfirm(current) {
    const name = current ? current.name : "";
    $("confirmText").textContent = tr("confirm.deleteTitle", { name });
    $("confirmCancel").textContent = tr("btn.cancel");
    $("confirmDelete").textContent = tr("btn.delete");
}

function hideConfirm() {
    $("confirmBar").hidden = true;
}

async function deleteProfile() {
    const current = profile();
    hideConfirm();
    if (!current) return;

    state.profiles = state.profiles.filter((p) => p.id !== current.id);
    if (!state.profiles.length) state.profiles.push(newProfile(1));
    state.activeProfileId = state.profiles[0].id;
    await persist(true);
    render();
    toast(tr("toast.deleted"));
}

function togglePower() {
    if (!profile()) return;
    state.enabled = state.enabled === false;
    hideConfirm();
    persist(true);
    render();
}

function startRename() {
    if (renaming) return;
    const current = profile();
    if (!current) return;

    renaming = true;
    const select = $("profileSelect");
    const input = document.createElement("input");
    input.className = "field pattern";
    input.type = "text";
    input.value = current.name;
    input.maxLength = 48;

    select.replaceWith(input);
    input.focus();
    input.select();

    const finish = (commit) => {
        if (!renaming) return;
        renaming = false;
        if (commit && input.value.trim()) current.name = input.value.trim();
        persist();
        if (input.parentNode) input.replaceWith(select);
        render();
    };

    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") finish(true);
        if (event.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
}

function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 1800);
}

function exportProfiles() {
    const payload = {
        app: "HeaderSwitcher",
        schema: 1,
        exportedAt: new Date().toISOString(),
        profiles: state.profiles,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "headerswitcher-profiles.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(tr("toast.exported"));
}

async function importProfiles(file) {
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const incoming = Array.isArray(parsed) ? parsed : parsed.profiles;
        if (!Array.isArray(incoming) || !incoming.length) throw new Error("shape");

        const imported = incoming.map((item, index) => ({
            id: uid("profile"),
            name: String(item.name || `Imported ${index + 1}`),
            color: typeof item.color === "string" ? item.color : "#4f46e5",
            filters: reid(Array.isArray(item.filters) ? item.filters : [], (r) => ({
                id: uid("row"),
                enabled: r.enabled !== false,
                mode: r.mode === "exclude" ? "exclude" : "include",
                value: String(r.value || ""),
            })),
            request: reid(Array.isArray(item.request) ? item.request : [], headerRow),
            response: reid(Array.isArray(item.response) ? item.response : [], headerRow),
            redirects: reid(Array.isArray(item.redirects) ? item.redirects : [], (r) => ({
                id: uid("row"),
                enabled: r.enabled !== false,
                from: String(r.from || ""),
                to: String(r.to || ""),
            })),
        }));

        state.profiles.push(...imported);
        state.activeProfileId = imported[0].id;
        await persist(true);
        render();
        toast(tr("toast.imported"));
    } catch {
        toast(tr("toast.invalid"));
    }
}

function headerRow(row) {
    return {
        id: uid("row"),
        enabled: row.enabled !== false,
        name: String(row.name || ""),
        value: String(row.value || ""),
    };
}

function reid(list, map) {
    return list.map((row) => map(row || {}));
}

/* ------------------------------------------------------------------ */
/* wiring                                                             */
/* ------------------------------------------------------------------ */

function wire() {
    $("tabs").addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-tab]");
        if (btn) switchTab(btn.dataset.tab);
    });

    $("langSwitch").addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-lang]");
        if (btn) setLanguage(btn.dataset.lang);
    });

    $("profileSelect").addEventListener("change", (event) => {
        state.activeProfileId = event.target.value;
        hideConfirm();
        persist();
        render();
    });

    $("newProfile").addEventListener("click", addProfile);
    $("deleteProfile").addEventListener("click", askDeleteProfile);
    $("renameProfile").addEventListener("click", startRename);

    $("powerToggle").addEventListener("click", togglePower);
    $("confirmCancel").addEventListener("click", hideConfirm);
    $("confirmDelete").addEventListener("click", deleteProfile);

    $("addRow").addEventListener("click", () => addRow(true));
    $("exportBtn").addEventListener("click", exportProfiles);
    $("importBtn").addEventListener("click", () => $("fileInput").click());

    $("fileInput").addEventListener("change", (event) => {
        const file = event.target.files && event.target.files[0];
        if (file) importProfiles(file);
        event.target.value = "";
    });

    // Keep two popups / the options page in sync.
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local" || !changes[STORE_KEY] || renaming) return;
        const next = changes[STORE_KEY].newValue;
        if (!next || !Array.isArray(next.profiles)) return;

        // Our own echo: state is already the source of truth, nothing to redraw.
        let payload = "";
        try {
            payload = JSON.stringify(next);
        } catch {}
        const echoAt = payload ? ownWrites.indexOf(payload) : -1;
        if (echoAt !== -1) {
            ownWrites.splice(echoAt, 1);
            return;
        }

        state = next;
        lang = resolveLang(state.uiLang);

        // A different context really did change things, but never rebuild the
        // DOM under an active caret - adopt the data and let the next render
        // pick it up.
        if (isEditing()) {
            pendingRender = true;
            renderStatus(profile());
            return;
        }
        render();
    });

    // Apply a change that arrived while the caret was in a field, once the
    // caret leaves - rebuilding mid-typing is what drops focus.
    document.addEventListener(
        "focusout",
        () => {
            setTimeout(() => {
                if (pendingRender && !isEditing()) {
                    pendingRender = false;
                    render();
                }
            }, 0);
        },
        true
    );
}

(async function main() {
    await load();
    wire();
    render();
})();

/**
 * HeaderSwitcher - content script.
 *
 * Reads the active profile, decides whether it applies to this document, and
 * hands the request headers to the page-level hook. The hook is the fallback
 * path: declarativeNetRequest handles the real network layer, but pages that
 * build requests in JavaScript benefit from being covered here as well.
 */

(() => {
    const api = globalThis.browser || globalThis.chrome;
    if (!api || !api.storage) return;

    const STORE_KEY = "headerswitcher:state";
    const CHANNEL = "__headerswitcher__";
    const SCRIPT_ID = "__headerswitcher_hook";

    function injectHook() {
        if (document.getElementById(SCRIPT_ID)) return;
        const parent = document.head || document.documentElement;
        if (!parent) {
            document.addEventListener("readystatechange", injectHook, { once: true });
            return;
        }
        const script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = api.runtime.getURL("page-hook.js");
        script.onerror = () => console.warn("[HeaderSwitcher] page hook blocked by page CSP");
        parent.appendChild(script);
    }

    function matches(pattern, url) {
        try {
            return new RegExp(
                String(pattern)
                    .split("*")
                    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
                    .join(".*")
            ).test(url);
        } catch {
            return false;
        }
    }

    function appliesToThisPage(profile, url) {
        const filters = (profile.filters || []).filter(
            (f) => f && f.enabled !== false && String(f.value || "").trim()
        );
        const includes = filters.filter((f) => f.mode === "include");
        const excludes = filters.filter((f) => f.mode === "exclude");

        if (includes.length && !includes.some((f) => matches(f.value.trim(), url))) return false;
        if (excludes.some((f) => matches(f.value.trim(), url))) return false;
        return true;
    }

    function headersForThisPage(state) {
        if (!state || !Array.isArray(state.profiles)) return [];
        // Same global switch as the rule engine - off means no page-level hook either.
        const on = typeof state.enabled === "boolean";
        const profile =
            state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
        if (!profile) return [];
        if (on ? !state.enabled : !!profile.paused) return [];
        if (!appliesToThisPage(profile, location.href)) return [];

        return (profile.request || [])
            .filter((row) => row && row.enabled !== false && String(row.name || "").trim())
            .map((row) => ({ name: String(row.name).trim(), value: String(row.value ?? "") }));
    }

    let lastPayload = "";

    function publish(headers) {
        const payload = JSON.stringify(headers);
        if (payload === lastPayload) return;
        lastPayload = payload;

        try {
            document.documentElement.dataset.shHeaders = payload;
        } catch {}

        try {
            window.postMessage({ channel: CHANNEL, headers }, "*");
        } catch {}

        try {
            window.dispatchEvent(new CustomEvent("headerswitcher:update", { detail: headers }));
        } catch {}
    }

    async function refresh() {
        try {
            const stored = await api.storage.local.get(STORE_KEY);
            publish(headersForThisPage(stored[STORE_KEY]));
        } catch (e) {
            console.warn("[HeaderSwitcher] cannot read state", e);
        }
    }

    injectHook();
    refresh();

    api.storage.onChanged.addListener((changes, area) => {
        if (area !== "local" || !changes[STORE_KEY]) return;
        publish(headersForThisPage(changes[STORE_KEY].newValue));
    });

    window.addEventListener("focus", () => {
        if (document.visibilityState === "visible") refresh();
    });
})();

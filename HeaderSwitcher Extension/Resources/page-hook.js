/**
 * HeaderSwitcher - page-world hook.
 *
 * Runs in the page context (injected by content.js) and applies the active
 * request headers to fetch / XMLHttpRequest calls made by the page itself.
 */

(() => {
    if (window.__switchHeaderHooked) return;
    window.__switchHeaderHooked = true;

    const CHANNEL = "__headerswitcher__";
    let headers = [];

    function readFromDom() {
        try {
            const raw = document.documentElement && document.documentElement.dataset.shHeaders;
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) headers = parsed;
        } catch {}
    }

    readFromDom();

    window.addEventListener("message", (event) => {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.channel !== CHANNEL || !Array.isArray(data.headers)) return;
        headers = data.headers;
    });

    window.addEventListener("headerswitcher:update", (event) => {
        if (Array.isArray(event && event.detail)) headers = event.detail;
        else readFromDom();
    });

    function current() {
        readFromDom();
        return Array.isArray(headers) ? headers : [];
    }

    function applyTo(target) {
        for (const item of current()) {
            try {
                target.set(item.name, item.value);
            } catch {
                // Some names (Host, Content-Length, ...) are forbidden for page JS.
            }
        }
    }

    const nativeFetch = window.fetch;
    if (typeof nativeFetch === "function") {
        window.fetch = function (input, init) {
            if (!current().length) return nativeFetch.apply(this, arguments);

            try {
                if (input instanceof Request) {
                    const merged = new Headers(input.headers);
                    if (init && init.headers) {
                        new Headers(init.headers).forEach((value, key) => merged.set(key, value));
                    }
                    applyTo(merged);
                    return nativeFetch.call(this, new Request(input, { ...init, headers: merged }));
                }
                const merged = new Headers(init && init.headers ? init.headers : undefined);
                applyTo(merged);
                return nativeFetch.call(this, input, { ...init, headers: merged });
            } catch {
                return nativeFetch.apply(this, arguments);
            }
        };
    }

    const nativeOpen = XMLHttpRequest.prototype.open;
    const nativeSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    const nativeSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function () {
        this.__shApplied = false;
        return nativeOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
        const lower = String(name).toLowerCase();
        if (current().some((h) => String(h.name).toLowerCase() === lower)) return;
        return nativeSetHeader.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function () {
        if (!this.__shApplied) {
            this.__shApplied = true;
            for (const item of current()) {
                try {
                    nativeSetHeader.call(this, item.name, item.value);
                } catch {}
            }
        }
        return nativeSend.apply(this, arguments);
    };

    console.debug("[HeaderSwitcher] page hook ready");
})();

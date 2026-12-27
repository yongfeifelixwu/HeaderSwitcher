const STRINGS = {
    en: {
        tagline: "Per-site request header switching.",
        "state-on": "The extension is on. You can turn it off in Safari \u2192 Settings \u2192 Extensions.",
        "state-off": "The extension is off. Turn it on in Safari \u2192 Settings \u2192 Extensions.",
        "state-unknown": "Open Safari \u2192 Settings \u2192 Extensions to enable HeaderSwitcher.",
        "open-preferences": "Quit and Open Safari Settings\u2026",
        hint: "Grant \u201cAllow on Every Website\u201d so header rules can apply."
    },
    zh: {
        tagline: "按站点切换请求头。",
        "state-on": "扩展已启用。可在 Safari \u2192 设置 \u2192 扩展 中关闭。",
        "state-off": "扩展已关闭。请在 Safari \u2192 设置 \u2192 扩展 中启用。",
        "state-unknown": "打开 Safari \u2192 设置 \u2192 扩展 来启用 HeaderSwitcher。",
        "open-preferences": "退出并打开 Safari 设置\u2026",
        hint: "请把网站访问权限设为「允许在所有网站」，规则才能生效。"
    }
};

let currentState = "state-unknown";
let lang = (navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en";

function paint() {
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : "en";
    document.querySelectorAll("[data-i18n]").forEach((node) => {
        const key = node.dataset.i18n;
        const text = STRINGS[lang][key];
        if (text) node.textContent = text;
    });
    const status = document.getElementById("status");
    if (status) {
        status.dataset.i18n = currentState;
        const text = STRINGS[lang][currentState];
        if (text) status.textContent = text;
        status.dataset.state = currentState.replace("state-", "");
    }
}

function show(enabled) {
    currentState = typeof enabled === "boolean"
        ? (enabled ? "state-on" : "state-off")
        : "state-unknown";
    paint();
}

function openPreferences() {
    if (window.webkit && window.webkit.messageHandlers.controller) {
        window.webkit.messageHandlers.controller.postMessage("open-preferences");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("open-preferences").addEventListener("click", openPreferences);
    paint();
});

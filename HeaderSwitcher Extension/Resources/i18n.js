/**
 * HeaderSwitcher - UI strings.
 *
 * The language is a user preference, not a system locale: it can be switched
 * at runtime from the popup and is persisted with the rest of the state.
 */

const MESSAGES = {
    en: {
        tagline: "Per-site header switching",
        "lang.zh": "中文",
        "lang.en": "English",
        "tab.request": "Request",
        "tab.response": "Response",
        "tab.redirect": "Redirect",
        "tab.filter": "Filters",

        "col.name": "Header",
        "col.value": "Value",
        "col.from": "Match URL",
        "col.to": "Replace with",
        "col.mode": "Rule",

        "ph.name": "Authorization",
        "ph.value": "Bearer …",
        "ph.from": "https://api.example.com/*",
        "ph.to": "https://localhost:3000/*",
        "ph.filter": "https://example.com/*",

        "mode.include": "Only",
        "mode.exclude": "Except",

        "btn.add": "Add row",
        "btn.remove": "Remove",
        "btn.pause": "Pause",
        "btn.resume": "Resume",
        "btn.cancel": "Cancel",
        "btn.delete": "Delete",
        "power.on": "On",
        "power.off": "Off",
        "power.onHint": "HeaderSwitcher is on — rules apply to every allowed site",
        "power.offHint": "HeaderSwitcher is off — no rules apply to any site",
        "btn.newProfile": "New profile",
        "btn.deleteProfile": "Delete profile",
        "btn.renameProfile": "Rename profile",
        "btn.import": "Import",
        "btn.export": "Export",

        "status.active": "{n} rule(s) active",
        "status.idle": "No active rules",
        "status.paused": "Paused",
        "status.disabled": "Disabled — no rules apply",

        "empty.request": "No request header yet. Add one below.",
        "empty.response": "No response header yet. Add one below.",
        "empty.redirect": "No redirect rule yet. Add one below.",
        "empty.filter": "No URL filter. Rules apply to every site.",

        "hint.filter":
            "Filters limit where this profile applies. Wildcards are supported, for example https://example.com/*.",
        "hint.redirect": "Use $1, $2 … in the target to reference wildcard captures.",

        "toast.saved": "Saved",
        "toast.profile": "Profile created",
        "toast.imported": "Profile imported",
        "toast.exported": "Exported",
        "toast.invalid": "Not a HeaderSwitcher file",
        "toast.deleted": "Profile deleted",
        "confirm.deleteTitle": "Delete “{name}” and all of its rules?",
        "confirm.deleteProfile": "Delete this profile and all of its rules?",
        "error.storage": "Cannot save. Reload the popup.",
    },
    zh: {
        tagline: "按站点切换请求头",
        "lang.zh": "中文",
        "lang.en": "English",
        "tab.request": "请求头",
        "tab.response": "响应头",
        "tab.redirect": "重定向",
        "tab.filter": "筛选",

        "col.name": "请求头",
        "col.value": "值",
        "col.from": "匹配网址",
        "col.to": "替换为",
        "col.mode": "规则",

        "ph.name": "Authorization",
        "ph.value": "Bearer …",
        "ph.from": "https://api.example.com/*",
        "ph.to": "https://localhost:3000/*",
        "ph.filter": "https://example.com/*",

        "mode.include": "仅",
        "mode.exclude": "排除",

        "btn.add": "添加一条",
        "btn.remove": "删除",
        "btn.pause": "暂停",
        "btn.resume": "恢复",
        "btn.cancel": "取消",
        "btn.delete": "删除",
        "power.on": "启用",
        "power.off": "禁用",
        "power.onHint": "HeaderSwitcher 已启用，规则对所有已授权网站生效",
        "power.offHint": "HeaderSwitcher 已禁用，所有规则都不生效",
        "btn.newProfile": "新建配置",
        "btn.deleteProfile": "删除配置",
        "btn.renameProfile": "重命名配置",
        "btn.import": "导入",
        "btn.export": "导出",

        "status.active": "{n} 条规则生效",
        "status.idle": "暂无生效规则",
        "status.paused": "已暂停",
        "status.disabled": "已禁用 · 所有规则不生效",

        "empty.request": "还没有请求头规则，点下面「添加一条」。",
        "empty.response": "还没有响应头规则，点下面「添加一条」。",
        "empty.redirect": "还没有重定向规则，点下面「添加一条」。",
        "empty.filter": "没有网址筛选，规则对所有网站生效。",

        "hint.filter": "筛选用来限制配置生效的网址，支持通配符，例如 https://example.com/*。",
        "hint.redirect": "替换目标里可用 $1、$2 引用通配符捕获的内容。",

        "toast.saved": "已保存",
        "toast.profile": "已新建配置",
        "toast.imported": "已导入配置",
        "toast.exported": "已导出",
        "toast.invalid": "这不是 HeaderSwitcher 的配置文件",
        "toast.deleted": "已删除配置",
        "confirm.deleteTitle": "删除「{name}」及其全部规则？",
        "confirm.deleteProfile": "删除当前配置及其全部规则？",
        "error.storage": "保存失败，请重新打开弹窗。",
    },
};

function resolveLang(pref) {
    if (pref === "zh" || pref === "en") return pref;
    const nav = (navigator.language || "en").toLowerCase();
    return nav.startsWith("zh") ? "zh" : "en";
}

function t(lang, key, vars) {
    const table = MESSAGES[lang] || MESSAGES.en;
    let text = table[key] != null ? table[key] : MESSAGES.en[key];
    if (text == null) return key;
    if (vars) {
        for (const [name, value] of Object.entries(vars)) {
            text = text.replace(new RegExp(`\\{${name}\\}`, "g"), String(value));
        }
    }
    return text;
}

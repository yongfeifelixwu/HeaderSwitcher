# HeaderSwitcher

[English](README.md) | **简体中文**

**在 macOS 的 Safari 里修改 HTTP 请求头。**

HeaderSwitcher 是一个原生 macOS 应用，内含一个 Safari Web Extension。你可以
创建多套可切换的配置（Profile），每套配置包含 HTTP 请求头/响应头规则和 URL
重定向规则，并可按站点过滤生效范围。它面向需要调试 API、CORS、CSP、鉴权
Token 和测试环境的 Web 开发者与 QA 工程师。

项目原工作名为 **SwitchHeader**，2026-12-27 改名为 HeaderSwitcher。

## 功能亮点

- 多套配置一键切换，支持全局开关
- 请求头、响应头、URL 重定向三类规则
- 每套配置可设置站点过滤（包含/排除）
- 规则通过 Safari 的 declarativeNetRequest 引擎生效——扩展本身不读取、
  不传输你的网络流量
- 纯本地存储，无账号、无统计、无任何网络请求
- 中英文双语界面

## 项目结构

| 路径 | 内容 |
|---|---|
| `HeaderSwitcher/` | macOS 宿主应用（Swift） |
| `HeaderSwitcher Extension/` | Safari Web Extension（MV3，原生 JS） |
| `HeaderSwitcher.xcodeproj/` | Xcode 工程 |
| `design/` | 品牌与图标源文件 |
| `tools/` | 图标生成与本地安装脚本 |

## 构建

用 Xcode 打开 `HeaderSwitcher.xcodeproj`，运行 `HeaderSwitcher` scheme；
或使用本地安装脚本：

```sh
tools/install.sh
```

然后在 Safari → 设置 → 扩展 中启用该扩展。

## 当前状态

v1.1 Debug 构建，正在向 v1.0 开发中。

## 许可

Copyright (C) 2026 Felix Wu

HeaderSwitcher 是自由软件：你可以依据自由软件基金会发布的 GNU 通用公共
许可证第 3 版（GPL-3.0）的条款重新分发和/或修改它。完整协议文本见
[LICENSE](LICENSE)。

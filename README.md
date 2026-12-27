# HeaderSwitcher

**English** | [简体中文](README.zh-CN.md)

**Modify HTTP headers for Safari on macOS.**

HeaderSwitcher is a native macOS app with a Safari Web Extension that lets you
create switchable profiles of HTTP request/response header rules and URL
redirects, scoped by site filters. It is built for web developers and QA
engineers who debug APIs, CORS, CSP, auth tokens, and staging environments.

Formerly developed under the working name **SwitchHeader**; renamed to
HeaderSwitcher on 2026-12-27.

## Highlights

- Multiple profiles, one-click switching, global on/off
- Request headers, response headers, and URL redirects
- Per-profile site filters (include/exclude)
- Rules applied through Safari's declarativeNetRequest engine — the extension
  does not read or transmit your traffic
- Local-only storage, no account, no analytics, no network requests
- Bilingual UI (English / 中文)

## Project layout

| Path | Contents |
|---|---|
| `HeaderSwitcher/` | macOS host app (Swift) |
| `HeaderSwitcher Extension/` | Safari Web Extension (MV3, vanilla JS) |
| `HeaderSwitcher.xcodeproj/` | Xcode project |
| `design/` | Brand and icon source files |
| `tools/` | Icon generation and local install scripts |

## Build

Open `HeaderSwitcher.xcodeproj` in Xcode and run the `HeaderSwitcher` scheme,
or use the local install script:

```sh
tools/install.sh
```

Then enable the extension in Safari → Settings → Extensions.

## Status

v1.1 Debug build, under active development toward v1.0.

## License

Copyright (C) 2026 Felix Wu

HeaderSwitcher is free software: you can redistribute it and/or modify it
under the terms of the GNU General Public License version 3 as published by
the Free Software Foundation. See [LICENSE](LICENSE) for the full text.

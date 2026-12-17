# Functional Steam

A [Millennium](https://steambrew.app) plugin for Steam. One plugin, many small fixes for parts of Steam that don't work the way they should. Each fix is independent.

## Fixes

1. **Collections page:** long collection names are shrunk to fit their card.
2. **Store and community pages:** the address line is a real text box. Edit it, press Enter or Send to load, or use Copy. Anything that isn't a Steam address searches the Steam store for games. Non-Steam links show "Invalid Steam link" and are never opened.
3. **Steam Settings:** a search box that jumps to the setting you want.
4. **Big Picture:** no more black screen when you Alt+Tab back to it while a game is running.
5. **Big Picture Settings:** the same search box. Press Y / triangle (or `/`, Ctrl+F on a keyboard) to open it.
6. **Big Picture on-screen keyboard:** uses the full window width.
7. **Controller low-battery notification:** names the controller (the custom name you set in Steam, otherwise the generic one). It is styled like the "Controller Connected" toast, with an orange outline at 15% and red at 5%, on desktop and in Big Picture.

## Install

1. Install Millennium.
2. Download `functional-steam.zip` from the latest release and extract it into `<Steam>\millennium\plugins\`, so you end up with `plugins\functional-steam\plugin.json`.
3. Restart Steam and enable "Functional Steam" in Millennium's plugin list.

## Build from source

```
node build.mjs
```

This joins `src/` into `.millennium/Dist/index.js`. No `npm install` needed.

## Notes

- No settings and no backend. English Steam client only (the settings search index is generated from Steam's English text).
- It hooks into Steam's UI, so a Steam update may need a fix.

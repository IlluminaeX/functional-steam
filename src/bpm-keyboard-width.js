// Fix 6: Steam's on-screen keyboard in Big Picture stops at 1280 px and leaves empty strips on wide windows.
// One style rule lets its key layout use the whole window width (the keys already stretch to fill their rows).
function watchBpmKeyboardWidth(doc) {
  const inst = w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance;
  if (!inst || inst.m_BrowserWindow?.document !== doc) return () => {}; // only the Big Picture window
  const style = doc.createElement("style");
  style.textContent = '.Cerulean [class*="Layout_"] { max-width: none !important; }';
  doc.head.appendChild(style);
  return () => style.remove();
}

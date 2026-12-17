// Shared helper: every Steam UI window that has a document (main window, Big Picture, pop-outs).
const w = window;
const TAG = "[functional-steam]";

// Steam's Settings window is a popup (not in SteamUIWindows). Found by its page-list column, whose class name is not hashed.
function settingsWindows() {
  const out = [];
  const popups = w.g_PopupManager?.m_mapPopups;
  const bpmDoc = w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance?.m_BrowserWindow?.document;
  if (!popups) return out;
  for (const [key, popup] of popups) {
    const doc = popup?.m_popup?.document;
    if (doc === bpmDoc) continue; // Big Picture has its own settings search (bpm-settings-search.js)
    if (doc?.title === "Millennium") continue; // Millennium's own settings window has the same page list, but it is not Steam's Settings
    if (doc?.body && doc.querySelector(".PageListColumn")) out.push({ key, doc });
  }
  return out;
}

function steamWindows() {
  const store = w.SteamUIStore?.m_WindowStore;
  const instances = [store?.GamepadUIMainWindowInstance, ...(store?.SteamUIWindows ?? [])];
  return instances
    .filter((instance) => instance?.m_BrowserWindow?.document)
    .map((instance) => ({ key: instance, doc: instance.m_BrowserWindow.document }));
}

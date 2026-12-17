// Fix 7: Steam's "Battery low - 15%" toast for a controller does not say WHICH controller. Steam creates the toast in
// ControllerStore.OnControllerBatteryStateInternal and the toast text comes from one localization token, so right before
// Steam makes the toast this puts the controller's name in front of that token's text. Patched once for the whole
// plugin (start() runs per window), undone when the last window stops.
const CB_TOKEN = "Notification_ControllerBatteryLow";
// the small Big Picture toast and the notification list use this text instead (percent in a separate element)
const CB_TOKEN_SHORT = "QuickAccess_Tab_Notifications_BatteryLow";
// Invisible mark between the name and Steam's text, so the toast can be laid out like "Controller Connected":
// bold title (Steam's text) over the controller name.
const CB_SEP = "\u2063";
let cbUsers = 0;
let cbLayoutTimer = null;
let cbBase = "Battery low - %1$s%"; // Steam's own title text, with the percent placeholder
let cbRecent = 0; // time of the last low-battery toast we put a name in

function cbLayoutDoc(doc) {
  if (!doc?.body || !doc.body.textContent.includes(CB_SEP)) return;
  for (const el of doc.body.querySelectorAll("div")) {
    if (el.childElementCount || !el.textContent.includes(CB_SEP)) continue;
    const [name, title] = el.textContent.split(CB_SEP);
    // Big Picture pill / notification list: the percent is a separate element next to this text. Only add the name, keep Steam's layout.
    if (el.nextElementSibling) {
      el.textContent = name + title;
      continue;
    }
    const nameBox = doc.createElement("div");
    const titleBox = doc.createElement("div");
    nameBox.textContent = name.replace(/:\s*$/, "");
    titleBox.textContent = title;
    el.textContent = "";
    // Same sizes and colours as Steam's "Controller Connected" toast (measured on Dani's theme).
    const S = (node, css) => {
      for (const decl of css.split(";")) {
        const i = decl.indexOf(":");
        if (i > 0) node.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim(), "important");
      }
    };
    S(el, "text-transform:none;text-align:left;letter-spacing:normal;line-height:normal;display:flex;flex-direction:column;width:205px;flex:none;");
    S(titleBox, "font-size:11px;font-weight:500;line-height:16px;letter-spacing:normal;color:rgb(232,220,192);");
    S(nameBox, "font-size:12px;font-weight:400;line-height:15px;letter-spacing:normal;color:rgb(143,179,190);");
    el.append(titleBox, nameBox);
    const panel = el.parentElement;
    const icon = el.previousElementSibling;
    if (panel) S(panel, "padding:10px;gap:12px;justify-content:flex-start;align-items:center;letter-spacing:normal;box-sizing:border-box;");
    if (icon?.tagName?.toLowerCase() === "svg") S(icon, "width:44px;height:44px;padding:4px 0 4px 8px;margin:0;box-sizing:border-box;flex:none;");
    // outline: orange when low, red at 5% or less
    const pct = parseInt(/(\d+)\s*%/.exec(title)?.[1] ?? "100", 10);
    const outline = pct <= 5 ? "rgb(230,40,40)" : "rgb(255,140,0)";
    const toast = panel?.parentElement;
    if (toast) toast.style.setProperty("border-color", outline, "important");
    // Steam also draws a pale 1px line just inside the border (inset shadow on the panel): same colour, so only one outline shows
    if (panel) panel.style.setProperty("box-shadow", `${outline} 0 0 0 1px inset, rgba(0,0,0,0.45) 0 4px 12px 0`, "important");
  }
}

// Big Picture: the toast is a native view that follows an empty fixed box in the Big Picture window (150px wide, sized for
// "BATTERY LOW"). With the name in it the text no longer fits, so that box is made wider while our toast is showing.
function cbUnwidenBpmToast(doc) {
  doc ||= w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance?.m_BrowserWindow?.document;
  doc?.querySelectorAll?.("[data-fs-wide]").forEach((el) => {
    el.style.removeProperty("width");
    el.style.removeProperty("height");
    delete el.dataset.fsWide;
  });
}

function cbWidenBpmToast() {
  const doc = w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance?.m_BrowserWindow?.document;
  if (!doc?.body) return;
  if (Date.now() - cbRecent > 20000) {
    cbUnwidenBpmToast(doc); // the same box carries every other Big Picture toast: give it back its normal width
    return;
  }
  for (const el of doc.body.querySelectorAll("div")) {
    if (el.childElementCount || el.dataset.fsWide) continue;
    const cs = doc.defaultView.getComputedStyle(el);
    if (cs.position === "fixed" && cs.width === "150px" && parseFloat(cs.height) < 40) {
      el.dataset.fsWide = "1";
      el.style.setProperty("width", "300px", "important");
      el.style.setProperty("height", "58px", "important");
    }
  }
  // the toast itself is drawn in its own native view; its document is reachable through the React fiber of the box above
  const box = doc.body.querySelector("[data-fs-wide]");
  const key = box && Object.keys(box).find((k) => k.startsWith("__reactFiber$"));
  if (!key) return;
  let fiber = box[key];
  for (let hops = 0; fiber && hops < 12; hops++, fiber = fiber.return) {
    for (let h = fiber.memoizedState, n = 0; h && n < 30; h = h.next, n++) {
      const view = h.memoizedState;
      if (view && typeof view === "object" && typeof view.GetRenderElement === "function") {
        cbLayoutBpmToast(view.GetRenderElement()?.ownerDocument);
        return;
      }
    }
  }
}

// Big Picture toast (a small pill: icon, "NAME: BATTERY LOW", "15%"): same layout and colours as the desktop one.
function cbLayoutBpmToast(vdoc) {
  const text = [...(vdoc?.body?.querySelectorAll("div") ?? [])].find((d) => !d.childElementCount && d.textContent.includes(CB_SEP) && d.nextElementSibling && !d.dataset.fsDone);
  if (!text) return;
  text.dataset.fsDone = "1";
  const [name] = text.textContent.split(CB_SEP);
  const pctEl = text.nextElementSibling;
  const pct = parseInt(/(\d+)/.exec(pctEl.textContent)?.[1] ?? "100", 10);
  const panel = text.parentElement;
  const icon = text.previousElementSibling;
  const nameBox = vdoc.createElement("div");
  const titleBox = vdoc.createElement("div");
  titleBox.textContent = cbBase.replace("%1$s", String(pct));
  nameBox.textContent = name.replace(/:\s*$/, "");
  text.textContent = "";
  text.append(titleBox, nameBox);
  const outline = pct <= 5 ? "rgb(230,40,40)" : "rgb(255,140,0)";
  cbStyle(text, "text-transform:none;text-align:left;letter-spacing:normal;line-height:normal;display:flex;flex-direction:column;flex:none;");
  cbStyle(titleBox, "font-size:11px;font-weight:500;line-height:16px;letter-spacing:normal;color:rgb(232,220,192);");
  cbStyle(nameBox, "font-size:12px;font-weight:400;line-height:15px;letter-spacing:normal;color:rgb(143,179,190);");
  cbStyle(pctEl, "display:none;");
  cbStyle(panel, `display:flex;align-items:center;justify-content:flex-start;padding:10px;gap:12px;box-sizing:border-box;width:276px;height:58px;border-radius:14px;letter-spacing:normal;box-shadow:${outline} 0 0 0 2px inset;`);
  if (icon?.tagName?.toLowerCase() === "svg") cbStyle(icon, "width:44px;height:44px;padding:4px 0 4px 8px;margin:0;box-sizing:border-box;flex:none;");
}

function cbStyle(node, css) {
  for (const decl of css.split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) node.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim(), "important");
  }
}

function cbLayoutAll() {
  cbWidenBpmToast();
  try {
    const docs = new Set();
    for (const [, popup] of w.g_PopupManager?.m_mapPopups ?? []) docs.add(popup?.m_popup?.document);
    for (const { doc } of steamWindows()) docs.add(doc);
    docs.forEach(cbLayoutDoc);
  } catch (e) {}
}
const cbNames = new Map(); // serial number -> the name Dani gave the controller in Steam ("" = none)
let cbService = null;
let cbTimer = null;

// Steam's "SteamInputManager" service (a module of its own chunk) answers GetControllerName for a serial number,
// that is where Steam's controller settings read the custom name from. Found by shape, not by its minified name.
async function cbFindService() {
  if (cbService) return cbService;
  for (const url of new Set(performance.getEntriesByType("resource").map((r) => r.name))) {
    if (!/chunk~[0-9a-f]+\.js/.test(url)) continue;
    try {
      const m = await import(url);
      for (const k of Object.keys(m)) if (m[k] && typeof m[k] === "object" && typeof m[k].GetControllerName === "function") return (cbService = m[k]);
    } catch (e) {}
  }
  return null;
}

async function cbRefreshNames() {
  try {
    const list = w.ControllerStore?.GetControllers?.() ?? [];
    if (!list.length) return;
    const svc = await cbFindService();
    if (!svc) return;
    for (const c of list) {
      const r = await svc.GetControllerName({ serial_number: c.strSerialNumber });
      cbNames.set(c.strSerialNumber, r.BSuccess() ? String(r.Body().controller_name() || "").trim() : "");
    }
  } catch (e) {}
}
let cbUndo = null;

function cbInstall() {
  const store = w.ControllerStore;
  const loc = w.LocalizationManager;
  const tokens = loc?.m_mapTokens;
  const base = tokens?.get(CB_TOKEN);
  const baseShort = tokens?.get(CB_TOKEN_SHORT);
  if (typeof base === "string") cbBase = base;
  const orig = store?.GetController;
  if (typeof orig !== "function" || !tokens || typeof base !== "string" || typeof baseShort !== "string") return null;

  const nameOf = (c) => {
    const custom = cbNames.get(c.strSerialNumber);
    if (custom) return custom.replace(/%/g, "");
    const name = String(c.strName || store.GetControllerTypeStringByIndex?.(c.nControllerIndex) || "").replace(/%/g, "").trim();
    if (!name) return "";
    // two controllers of the same kind: number them by their position
    const same = store.GetControllers().filter((o) => o.strName === c.strName).sort((a, b) => a.nControllerIndex - b.nControllerIndex);
    return same.length > 1 ? `${name} ${same.findIndex((o) => o.nControllerIndex === c.nControllerIndex) + 1}` : name;
  };

  // Steam's OnControllerBatteryStateInternal (locked, cannot be replaced) calls this.GetController(index) right after it
  // stores the new level and before it decides to show the toast. Same test as Steam's: level < 20 and not shown yet.
  const patched = function (index) {
    const c = orig.call(this, index);
    try {
      if (c && c.ucBatteryLevel < 20 && c.ucBatteryLevel <= 40 && !this.m_controllerBatteryNotifications.has(c.strSerialNumber)) {
        const name = nameOf(c);
        if (name) {
          tokens.set(CB_TOKEN, `${name}: ${CB_SEP}${base}`);
                    cbRecent = Date.now();
          tokens.set(CB_TOKEN_SHORT, `${name}: ${CB_SEP}${baseShort}`);
        }
      }
    } catch (e) {
      console.warn(TAG, "controller-battery", e);
    }
    return c;
  };
  store.GetController = patched;
  cbRefreshNames();
  cbTimer = setInterval(cbRefreshNames, 5000);
  cbLayoutTimer = setInterval(cbLayoutAll, 100);
  return () => {
    clearInterval(cbTimer);
    cbTimer = null;
    clearInterval(cbLayoutTimer);
    try { cbUnwidenBpmToast(); } catch (e) {}
    cbLayoutTimer = null;
    if (store.GetController === patched) delete store.GetController;
    tokens.set(CB_TOKEN, base);
    tokens.set(CB_TOKEN_SHORT, baseShort);
  };
}

function watchControllerBattery(doc) {
  try {
    if (cbUsers === 0) cbUndo = cbInstall();
    cbUsers++;
  } catch (e) {
    console.warn(TAG, "controller-battery", e);
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--cbUsers <= 0) {
      cbUsers = 0;
      try { cbUndo?.(); } catch (e) {}
      cbUndo = null;
    }
  };
}

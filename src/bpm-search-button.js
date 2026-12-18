// Fix 5b: the Y / triangle button in Big Picture opens a search. On Settings it opens the settings search box
// (bpm-settings-search.js) with Steam's on-screen keyboard; anywhere the top search bar is showing, it jumps into that bar
// and opens Steam's search. A "Search" hint with the button icon is added to the footer next to Select / Back.
const BSB_Y_BUTTON = 4; // Steam's number for the 4th face button (Y / triangle): 1 = A, 2 = B, 3 = X, 4 = Y
const BSB_HINT = "data-fs-search-hint";
const BSB_R3_BUTTON = 16; // R3 / right-stick click: Steam's own Y action (Sort by, ...) is moved here while Y is Search
const BSB_R3_GLYPH = "/steaminputglyphs/shared_r3.svg";

// Icon of the Y / triangle button in the pad style the footer already uses. Taken from the footer's own A / B icon, so the
// file name is always one Steam really has (with no controller Steam shows "shared_button_a.svg"; PlayStation has "ps_button_x" = cross, "ps_button_triangle").
function bpmTriangleGlyph(doc) {
  // face-button icons Steam really uses: shared_button_a/b/x/y (no controller), ps_button_x (cross) / circle / square / triangle (PlayStation)
  const re = /^(.*\/)([a-z0-9]+?)_((?:color_)?button_)(?:a|b|x|y|circle|square|triangle)\.svg$/;
  for (const img of doc?.querySelectorAll('img[src*="steaminputglyphs"][src*="_button_"]') ?? []) {
    if (img.closest(`[${BSB_HINT}]`)) continue; // not our own icon
    const m = re.exec(img.getAttribute("src") || "");
    if (m) return `${m[1]}${m[2]}_${m[3]}${/^ps/.test(m[2]) ? "triangle" : "y"}.svg`;
  }
  return "/steaminputglyphs/shared_button_y.svg";
}

function watchBpmSearchButton(doc) {
  const win = doc.defaultView;
  const inst = w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance;
  if (!win || !inst || inst.m_BrowserWindow?.document !== doc || !w.FocusNavController) return () => {}; // only the Big Picture window
  const pathname = () => inst.m_history?.location?.pathname || "";
  const settingsBox = () => (pathname().startsWith("/settings") ? doc.querySelector(".bss-input") : null);
  const topSearch = () => {
    const el = doc.querySelector('input[type="search"]');
    return el && el.offsetWidth > 0 && el.offsetHeight > 0 ? el : null;
  };

  let passY = false; // true while we hand Y to Steam ourselves (so our own handler lets it through)
  const movedHints = new Map(); // Steam's own Y hint icons we re-labelled as R3: img -> [src, aria-label]
  function restoreMoved() {
    for (const [img, [src, label]] of movedHints) { if (!img.isConnected) continue; img.src = src; img.setAttribute("aria-label", label); }
    movedHints.clear();
  }
  function sendY() {
    passY = true;
    try {
      w.FocusNavController.DispatchVirtualGamepad("vgp_onbuttondown", { button: BSB_Y_BUTTON, source: 3, is_repeat: false });
      w.FocusNavController.DispatchVirtualGamepad("vgp_onbuttonup", { button: BSB_Y_BUTTON, source: 3 });
    } finally { passY = false; }
  }

  function act() {
    const box = settingsBox();
    if (box) return box.dispatchEvent(new win.Event("bss-open"));
    const top = topSearch();
    if (!top) return;
    top.focus();
    // the same "OK" press Steam's own search bar gets: opens the search page and Steam's on-screen keyboard
    w.FocusNavController.DispatchVirtualGamepad("vgp_onbuttondown", { button: 1, source: 3, is_repeat: false });
    w.FocusNavController.DispatchVirtualGamepad("vgp_onbuttonup", { button: 1, source: 3 });
  }

  // Sees every button first (also right after Back closed a keyboard, when Steam's own focus handling can swallow it).
  // Does nothing while a keyboard is up (there the button is the keyboard's own) or when the page has no search to open.
  const reg = w.FocusNavController.SetCatchAllGamepadInput((button, isDown, isRepeat) => {
    try {
      if (!isDown || isRepeat) return false;
      (w.__fsButtons ||= []).push(button); // last buttons seen: lets Y's number be checked on a real controller
      if (w.__fsButtons.length > 20) w.__fsButtons.shift();
      if (passY) return false;
      if (button === BSB_R3_BUTTON) { // R3 does what Y would have done in Steam (Sort by, ...), on pages where Y is Search
        // only while the page really has a Y action (its footer hint is showing, relabelled R3 by syncHint); otherwise R3 stays Steam's own
        const hasY = [...movedHints.keys()].some((img) => img.isConnected && img.offsetWidth > 0);
        if (!hasY || !topSearch() || inst.VirtualKeyboardManager?.m_bIsInlineVirtualKeyboardOpen?.Value) return false;
        sendY();
        return true;
      }
      if (button !== BSB_Y_BUTTON || doc !== inst.m_BrowserWindow?.document) return false;
      if (inst.VirtualKeyboardManager?.m_bIsInlineVirtualKeyboardOpen?.Value) return false;
      if (!settingsBox() && !topSearch()) return false;
      act();
      return true;
    } catch (e) {
      console.warn(TAG, "bpm-search-button", e);
      return false;
    }
  });

  // footer hint
  function syncHint() {
    const wanted = !!(settingsBox() || topSearch());
    const have = doc.querySelector(`[${BSB_HINT}]`);
    if (!wanted) { restoreMoved(); return have?.remove(); }
    if (topSearch()) { // Steam's own Y action (Sort by) now lives on R3: show that on its footer hint
      for (const img of doc.querySelectorAll('img[src*="steaminputglyphs"]')) {
        if (img.closest(`[${BSB_HINT}]`)) continue;
        if (movedHints.has(img)) { if (img.getAttribute("src") !== BSB_R3_GLYPH) img.src = BSB_R3_GLYPH; continue; } // Steam re-rendered it
        const label = img.getAttribute("aria-label") || "";
        if (label === "Y Button" || /_button_(?:y|triangle)\.svg$/.test(img.getAttribute("src") || "")) {
          movedHints.set(img, [img.getAttribute("src"), label]);
          img.src = BSB_R3_GLYPH;
          img.setAttribute("aria-label", "R3 Button");
        }
      }
    } else restoreMoved();
    const imgs = [...doc.querySelectorAll('img[src*="steaminputglyphs"]')];
    // hints of the footer: [Menu] [spacer] [...hints]; the first hint after the Menu one is the left-most on the right
    const hints = imgs.map((i) => i.parentElement?.parentElement).filter((h) => h && h.parentElement && !h.hasAttribute(BSB_HINT));
    // other glyphs (the L1 / R1 tab icons) live elsewhere: the footer is the lowest group of hints
    const lowest = (h) => h.getBoundingClientRect().top;
    const bottom = hints.length ? Math.max(...hints.map(lowest)) : 0;
    const barHints = hints.filter((h) => lowest(h) >= bottom - 2);
    const bar = barHints[0]?.parentElement;
    // always right next to Select / Back: before the second-to-last hint (Select), or before Back when it is the only one
    const rest = barHints.filter((h) => h.parentElement === bar && h !== bar.firstElementChild);
    const first = rest.length > 1 ? rest[rest.length - 2] : rest[0];
    if (!bar || !first) return have?.remove();
    if (have && have.nextElementSibling === first) {
      // a different controller was connected: follow the icon style of the footer
      const mine = have.querySelector("img"), glyph = bpmTriangleGlyph(doc);
      if (mine && mine.getAttribute("src") !== glyph) mine.src = glyph;
      return;
    }
    have?.remove();
    const hint = first.cloneNode(true);
    hint.setAttribute(BSB_HINT, "1");
    const img = hint.querySelector("img");
    img.src = bpmTriangleGlyph(doc);
    img.setAttribute("aria-label", "Y Button");
    const label = [...hint.querySelectorAll("*")].find((e) => !e.children.length && e.textContent.trim());
    if (label) label.textContent = "Search";
    bar.insertBefore(hint, first);
  }
  const safeSync = () => { try { syncHint(); } catch (e) { console.warn(TAG, "bpm-search-button hint", e); } };
  // Steam adds and removes footer hints as pages load; re-place ours in the same moment (observer callbacks run before the next paint)
  let watched = null;
  const mo = new win.MutationObserver(safeSync);
  const timer = setInterval(() => {
    safeSync();
    const bar = doc.querySelector(`[${BSB_HINT}]`)?.parentElement || null;
    if (bar !== watched) { mo.disconnect(); watched = bar; if (bar) mo.observe(bar, { childList: true }); }
  }, 250);

  return () => {
    clearInterval(timer);
    mo.disconnect();
    try { reg?.Unregister(); } catch (e) {}
    restoreMoved();
    doc.querySelector(`[${BSB_HINT}]`)?.remove();
  };
}

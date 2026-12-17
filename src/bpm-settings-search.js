// Fix 5: a search box in Big Picture's Settings (same idea as Fix 3 on the desktop Settings window). The labels of every
// settings page come from a ready-made list (bpm-settings-index.js), so results appear at once. A result opens its
// page and highlights the setting. Click the box, or press "/" or Ctrl+F on the Settings screen, to type.
// The Settings screen is a route of the Big Picture window, not a window of its own, so this watches for it to appear.
const BSS_CSS = `
.bss-box { position: absolute; left: 0; right: 0; bottom: 42px; height: 56px; box-sizing: border-box; padding: 13px 12px; z-index: 5;
  background: rgb(43,45,51); border-top: 1px solid rgba(255,255,255,.08); }
.bss-kb .bss-box { bottom: 0; }
.bss-kb .bss-results { bottom: 56px; }
.bss-field { position: relative; height: 30px; }
.bss-glyph { position: absolute; right: 8px; top: 7px; width: 16px; height: 16px; pointer-events: none; opacity: .9; }
.bss-has .bss-glyph { display: none; }
.bss-input { width: 100%; height: 100%; box-sizing: border-box; padding: 0 38px 0 10px; font: inherit; font-size: 14px; color: inherit;
  background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.16); border-radius: 8px; outline: none; }
.bss-input:focus { border-color: rgba(255,255,255,.45); background: rgba(255,255,255,.11); }
.bss-clear { position: absolute; right: 4px; top: 4px; width: 22px; height: 22px; padding: 0; display: none; align-items: center; justify-content: center;
  color: inherit; background: transparent; border: 0; border-radius: 6px; cursor: pointer; opacity: .7; font-size: 16px; line-height: 1; }
.bss-clear:hover { opacity: 1; background: rgba(255,255,255,.12); }
.bss-box.bss-has .bss-clear { display: flex; }
.bss-results { display: none; position: absolute; left: 0; right: 0; top: 0; bottom: 98px; z-index: 4; overflow-y: auto; padding: 48px 8px 8px 8px; background: rgb(43,45,51); }
.bss-searching .bss-results { display: block; }
.bss-item { padding: 7px 10px; margin-bottom: 2px; border-radius: 8px; cursor: pointer; }
.bss-item:hover { background: rgba(255,255,255,.1); }
.bss-item .bss-t { font-size: 14px; line-height: 1.25; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.bss-item .bss-p { font-size: 12px; opacity: .6; margin-top: 2px; }
.bss-note { padding: 8px 10px; font-size: 13px; opacity: .7; }
@keyframes bss-flash { 0%, 60% { box-shadow: 0 0 0 2px rgba(255,214,102,.9); background: rgba(255,214,102,.14); } 100% { box-shadow: 0 0 0 2px rgba(255,214,102,0); background: transparent; } }
.bss-hit { border-radius: 6px; animation: bss-flash 2.2s ease-out 1; }
`;

function watchBpmSettingsSearch(doc) {
  const win = doc.defaultView;
  const inst = w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance;
  if (!win || !inst || inst.m_BrowserWindow?.document !== doc) return () => {}; // only the Big Picture window
  let mounted = null; // { col, unmount }

  function mount(col) {
    const list = col.children[0]; // Steam's page list; hidden while searching
    if (!list) return null;
    const sleep = (ms) => new Promise((r) => win.setTimeout(r, ms));
    const oldPosition = col.style.position;
    const oldPad = col.style.paddingBottom;
    col.style.paddingBottom = "98px"; // the box band sits under the menu list, nothing runs beneath it
    if (getComputedStyle(col).position === "static") col.style.position = "relative";

    const style = doc.createElement("style");
    style.textContent = BSS_CSS;
    doc.head.appendChild(style);

    const box = doc.createElement("div");
    box.className = "bss-box";
    const input = doc.createElement("input");
    input.className = "bss-input";
    input.type = "text";
    input.placeholder = "Search settings";
    input.spellcheck = false;
    input.autocomplete = "off";
    const clear = doc.createElement("button");
    clear.className = "bss-clear";
    clear.type = "button";
    clear.title = "Clear";
    clear.textContent = "×";
    const field = doc.createElement("div");
    field.className = "bss-field";
    const glyph = doc.createElement("img");
    glyph.className = "bss-glyph";
    glyph.src = bpmTriangleGlyph(doc);
    glyph.alt = "Y";
    field.append(input, clear, glyph);
    box.append(field);
    const results = doc.createElement("div");
    results.className = "bss-results";
    col.append(box, results);

    let stopped = false;
    const navItems = () => [...list.children].filter((el) => el.textContent.trim());
    const pageLabel = (nav) => nav.textContent.trim();
    // While a page is switching, the old page is still in the DOM: take the block whose header is the wanted page.
    const content = (label) => [...doc.querySelectorAll(".DialogContent_InnerWidth")].find((c) => c.querySelector(".DialogHeader")?.textContent.trim() === label);

    async function pageReady(label) {
      let last = -1;
      for (let i = 0; i < 30 && !stopped; i++) {
        await sleep(60);
        const len = content(label)?.innerText.length ?? -2;
        if (len >= 0 && len === last) return;
        last = len;
      }
    }

    function searchIndex() {
      const out = [];
      const pages = navItems().map(pageLabel);
      for (const page of new Set([...Object.keys(BSEARCH_INDEX), ...pages])) {
        out.push({ page, text: page });
        for (const text of BSEARCH_INDEX[page] ?? []) out.push({ page, text });
      }
      return out;
    }

    let shown = [];
    function render(query) {
      results.textContent = "";
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const rank = (e) => {
        const t = e.text.toLowerCase();
        return (t.startsWith(words[0]) ? 0 : t.includes(" " + words[0]) ? 1 : 2) * 1000 + Math.min(t.length, 999); // label starts first, long descriptions last
      };
      shown = searchIndex().filter((e) => words.every((w_) => e.text.toLowerCase().includes(w_))).sort((a, b) => rank(a) - rank(b)).slice(0, 60);
      if (!shown.length) {
        const n = doc.createElement("div");
        n.className = "bss-note";
        n.textContent = "No settings found";
        results.append(n);
        return;
      }
      for (const hit of shown) {
        const row = doc.createElement("div");
        row.className = "bss-item";
        const t = doc.createElement("div");
        t.className = "bss-t";
        t.textContent = hit.text;
        t.title = hit.text;
        const p = doc.createElement("div");
        p.className = "bss-p";
        p.textContent = hit.page;
        row.append(t, p);
        row.addEventListener("click", () => jump(hit));
        results.append(row);
      }
    }

    async function jump(hit) {
      reset();
      const nav = navItems().find((el) => pageLabel(el) === hit.page);
      if (!nav) return;
      nav.click();
      await pageReady(hit.page);
      if (stopped || hit.text === hit.page) return;
      const c = content(hit.page);
      const el = c && [...c.querySelectorAll("*")].find((e) => !e.children.length && e.textContent.replace(/\s+/g, " ").trim() === hit.text);
      if (!el) return;
      el.scrollIntoView({ block: "center" });
      const mark = el.parentElement || el;
      mark.classList.remove("bss-hit");
      void mark.offsetWidth;
      mark.classList.add("bss-hit");
      win.setTimeout(() => mark.classList.remove("bss-hit"), 2400);
    }

    function reset() {
      input.value = "";
      box.classList.remove("bss-has");
      col.classList.remove("bss-searching");
      list.style.display = "";
      results.textContent = "";
      shown = [];
    }

    function onInput() {
      const q = input.value.trim();
      box.classList.toggle("bss-has", !!input.value);
      if (!q) return reset();
      col.classList.add("bss-searching");
      list.style.display = "none";
      render(q);
    }

    // Controller: the Y / triangle button (bpm-search-button.js) sends "bss-open"; show Steam's own on-screen keyboard for the box
    const vk = inst.VirtualKeyboardManager;
    let vkRef = null;
    let vkOpen = false;
    // with Steam's keyboard up the footer is covered: the box drops to the column's bottom edge and takes less room
    const setKb = (on) => { col.classList.toggle("bss-kb", on); col.style.paddingBottom = on ? "56px" : "98px"; };
    // when Back closes the keyboard, the box must stop taking input
    const kbTimer = win.setInterval(() => { if (vkOpen && !vk.m_bIsInlineVirtualKeyboardOpen?.Value) { vkOpen = false; input.blur(); } setKb(vkOpen); }, 50);
    const closeKeyboard = () => { if (vkOpen) { vkOpen = false; try { vk.SetVirtualKeyboardHidden(); } catch (e) {} } setKb(false); };
    input.addEventListener("bss-open", () => {
      setKb(true); // move the box first, so it is already in place when the keyboard slides up
      input.focus();
      try {
        vkRef ||= vk.CreateVirtualKeyboardRef({
          onEnterKeyPress: () => { if (shown[0]) jump(shown[0]); input.blur(); return "VKClose"; },
          onKeyboardNavOut: () => { input.blur(); return "VKClose"; },
          BIsElementValidForInput: () => true,
          strEnterKeyLabel: "Search",
        });
        vkRef.ShowVirtualKeyboard();
        vkOpen = true;
      } catch (e) { console.warn(TAG, "bpm-settings-search keyboard", e); }
    });
    input.addEventListener("blur", closeKeyboard);
    input.addEventListener("input", onInput);
    input.addEventListener("keydown", (e) => {
      e.stopPropagation(); // typing must not trigger Steam's own shortcuts or move its focus
      if (e.key === "Escape") { e.preventDefault(); if (input.value) reset(); else input.blur(); }
      else if (e.key === "Enter" && shown[0]) { e.preventDefault(); jump(shown[0]); input.blur(); }
    });
    input.addEventListener("keyup", (e) => e.stopPropagation());
    input.addEventListener("keypress", (e) => e.stopPropagation());
    clear.addEventListener("mousedown", (e) => e.preventDefault());
    clear.addEventListener("click", () => { reset(); input.focus(); });

    // "/" or Ctrl+F on the Settings screen jumps to the box (a keyboard has no other way to reach it)
    const onKey = (e) => {
      if (e.target === input || e.altKey || e.metaKey) return;
      if ((e.key === "/" && !e.ctrlKey) || (e.key.toLowerCase() === "f" && e.ctrlKey)) {
        e.preventDefault();
        e.stopPropagation();
        input.focus();
      }
    };
    doc.addEventListener("keydown", onKey, true);

    return () => {
      stopped = true;
      win.clearInterval(kbTimer);
      closeKeyboard();
      col.classList.remove("bss-kb");
      doc.removeEventListener("keydown", onKey, true);
      col.classList.remove("bss-searching");
      list.style.display = "";
      col.style.paddingBottom = oldPad;
      col.style.position = oldPosition;
      box.remove();
      results.remove();
      style.remove();
      for (const el of doc.querySelectorAll(".bss-hit")) el.classList.remove("bss-hit");
    };
  }

  const sync = () => {
    try {
      const onSettings = (inst.m_history?.location?.pathname || "").startsWith("/settings");
      const col = onSettings ? doc.querySelector(".PageListColumn") : null;
      if (mounted && mounted.col !== col) { mounted.unmount(); mounted = null; } // left Settings, or Steam rebuilt the page
      if (col && !mounted) {
        const unmount = mount(col);
        if (unmount) mounted = { col, unmount };
      }
    } catch (e) {
      console.warn(TAG, "bpm-settings-search", e);
    }
  };
  const timer = setInterval(sync, 500);
  sync();
  return () => {
    clearInterval(timer);
    mounted?.unmount();
    mounted = null;
  };
}

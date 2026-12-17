// Fix: the address line under Steam's tabs (store, community, ...) only showed the link and copied it on click.
// This hides that line and puts a real text box in its place: edit the address, press Enter or the Send button and
// the page loads. Text that is not an address searches the Steam store (games only). Only Steam links load: anything
// else shows "Invalid Steam link" and nothing is opened (steam://openurl would hand other sites to the user's web browser).
// A Copy button copies the page's link.
// Steam's own element is only hidden (never removed or changed), so Steam keeps updating it and we read the page's
// current address from it.
const URLBAR_SEARCH = "https://store.steampowered.com/search/?category1=998&term="; // category1=998 = Games only
const URLBAR_STEAM_HOSTS = ["steampowered.com", "steamcommunity.com"]; // and their subdomains
const URLBAR_ERROR = "Invalid Steam link";
const URLBAR_SCHEME_RE = /^[a-z][a-z0-9+.-]*:\/\/\S+$/i; // what Steam's line shows, e.g. https://store.steampowered.com/app/220/
const URLBAR_HOST_RE = /^(?:localhost|(?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?(?:[\/?#]\S*)?$/i; // store.steampowered.com/app/220

function urlBarIsSteam(href) {
  let u;
  try { u = new URL(href); } catch (e) { return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.username || u.password) return false; // store.steampowered.com@other.site tricks
  return URLBAR_STEAM_HOSTS.some((host) => u.hostname === host || u.hostname.endsWith("." + host));
}

// What a typed text should do: { empty }, { invalid } (an address that is not a Steam page), or { url } to load.
function urlBarTarget(raw) {
  const text = raw.trim();
  if (!text) return { empty: true };
  let url;
  if (/^https?:\/\/\S+$/i.test(text)) url = text; // a full web address
  else if (/^[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(text)) return { invalid: true }; // another kind of link (ftp://, file://, steam://)
  else if (URLBAR_HOST_RE.test(text)) url = "https://" + text; // an address without https://
  else return { url: URLBAR_SEARCH + encodeURIComponent(text) }; // anything else: search the store for games
  return urlBarIsSteam(url) ? { url } : { invalid: true };
}

const URLBAR_CSS = `
.fsu-wrap { position: relative; display: flex; align-items: center; gap: 4px; flex: 1 1 auto; min-width: 0; margin: 0 8px 0 0; cursor: default; }
.fsu-input { flex: 1 1 auto; min-width: 0; height: 26px; box-sizing: border-box; padding: 0 10px; font: inherit; font-size: 12px;
  color: var(--fsu-color, inherit); background: transparent; border: 1px solid transparent; border-radius: 8px; outline: none; cursor: text; text-overflow: ellipsis; transition: background .12s, border-color .12s; }
.fsu-input:hover { background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.12); }
.fsu-input:focus { border-color: rgba(255,255,255,.4); background: rgba(255,255,255,.1); }
.fsu-wrap.fsu-bad .fsu-input { border-color: #e5534b; }
.fsu-msg { position: absolute; right: 64px; top: 50%; transform: translateY(-50%); padding: 2px 8px; font-size: 11px; font-weight: 600; color: #ff8a80;
  background: rgba(60,14,14,.92); border: 1px solid #e5534b; border-radius: 6px; pointer-events: none; display: none; }
.fsu-wrap.fsu-bad .fsu-msg { display: block; }
.fsu-btn { opacity: .75; flex: 0 0 auto; width: 26px; height: 26px; padding: 0; display: flex; align-items: center; justify-content: center;
  color: var(--fsu-color, inherit); background: transparent; border: 1px solid transparent; border-radius: 8px; cursor: pointer; }
.fsu-btn:hover { opacity: 1; background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.14); }
.fsu-btn svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
`;
const URLBAR_ICONS = {
  send: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
};

// Put text on the clipboard. The async API needs the window focused; fall back to a hidden textarea.
function urlBarCopy(doc, text) {
  const fallback = () => {
    const area = doc.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    doc.body.appendChild(area);
    area.select();
    try { doc.execCommand("copy"); } catch (e) { console.warn(TAG, "copy failed", e); }
    area.remove();
  };
  try {
    doc.defaultView.navigator.clipboard.writeText(text).catch(fallback);
  } catch (e) {
    fallback();
  }
}

function watchUrlBar(doc) {
  const style = doc.createElement("style");
  style.textContent = URLBAR_CSS;
  doc.head.appendChild(style);

  let line = null; // Steam's own address line (hidden by us)
  let wrap = null; // our box
  let input = null;
  let copyBtn = null;
  let msgTimer;
  let msgEl = null;
  let guardedRow = null;
  const SWALLOWED = ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "dblclick"];
  const swallowRowClick = (e) => { if (e.target === e.currentTarget) e.stopPropagation(); };

  const pageUrl = () => (line ? line.textContent.trim() : "");

  // The error pill inside the box: kind "bad" shows it, null hides it.
  function showMsg(kind, text, ms) {
    clearTimeout(msgTimer);
    if (!wrap) return;
    wrap.classList.remove("fsu-bad");
    if (!kind) return;
    msgEl.textContent = text;
    wrap.classList.add("fsu-" + kind);
    msgTimer = setTimeout(() => showMsg(null), ms);
  }

  function go() {
    const target = urlBarTarget(input.value);
    if (target.empty) return;
    if (target.invalid) return showMsg("bad", URLBAR_ERROR, 3500); // nothing is opened, the typed text stays so it can be fixed
    if (!w.SteamClient?.URL?.ExecuteSteamURL) return console.warn(TAG, "SteamClient.URL is not available");
    showMsg(null);
    w.SteamClient.URL.ExecuteSteamURL("steam://openurl/" + target.url);
    input.blur(); // the box shows the new address once Steam's line updates
  }

  function button(kind, title, onClick) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "fsu-btn";
    b.title = title;
    b.innerHTML = URLBAR_ICONS[kind];
    b.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the box so its blur does not undo typing
    b.addEventListener("click", onClick);
    return b;
  }

  function build() {
    wrap = doc.createElement("div");
    wrap.className = "fsu-wrap";
    wrap.style.setProperty("--fsu-color", getComputedStyle(line).color);
    input = doc.createElement("input");
    input.className = "fsu-input";
    input.type = "text";
    input.spellcheck = false;
    input.autocomplete = "off";
    input.placeholder = "Enter an address or search the Steam store";
    input.addEventListener("focus", () => input.select());
    // A click that focuses the box selects the whole address (like a browser). The mouse-up of that click would
    // otherwise place the cursor inside the text and typing would land in the middle of the old address.
    let freshClick = false;
    input.addEventListener("mousedown", () => { freshClick = doc.activeElement !== input; });
    input.addEventListener("mouseup", (e) => {
      if (!freshClick) return;
      freshClick = false;
      e.preventDefault();
      input.select();
    });
    input.addEventListener("blur", () => { input.value = pageUrl(); showMsg(null); }); // an unsent edit is dropped, like a browser
    input.addEventListener("input", () => showMsg(null));
    input.addEventListener("keydown", (e) => {
      e.stopPropagation(); // Steam must not treat typing as hotkeys
      if (e.key === "Enter") { e.preventDefault(); go(); }
      else if (e.key === "Escape") { input.value = pageUrl(); input.blur(); }
    });
    input.addEventListener("keyup", (e) => e.stopPropagation());
    input.addEventListener("keypress", (e) => e.stopPropagation());
    const send = button("send", "Go (Enter)", go);
    copyBtn = button("copy", "Copy link", (e) => {
      // Click Steam's own (hidden) address line: Steam copies the link and shows its own "Copied!" tag at the mouse.
      // The click is aimed at the line itself, so the row guard below lets it through.
      line.dispatchEvent(new doc.defaultView.MouseEvent("click", { bubbles: true, cancelable: true, view: doc.defaultView, clientX: e.clientX, clientY: e.clientY }));
      urlBarCopy(doc, pageUrl()); // same text again, in case a Steam update changes its own handler
    });
    msgEl = doc.createElement("span");
    msgEl.className = "fsu-msg";
    wrap.append(input, msgEl, send, copyBtn);
    // clicks inside our box must not reach Steam's own "click copies the link" handling
    for (const type of ["click", "mousedown", "mouseup", "dblclick"]) wrap.addEventListener(type, (e) => e.stopPropagation());
    line.style.display = "none";
    line.after(wrap);
    stretchRow();
    input.value = pageUrl();
  }

  // Steam's row (globe + address) is sized to its content; let it take all the free width so our box can fill it.
  // Also: Steam's "click copies the link" handler sits on this row, so a click on the row's own empty space (the margins
  // and edges around our box) would still copy. Swallow clicks aimed at the row itself; the globe icon is a child and is untouched.
  function stretchRow() {
    const row = line.parentElement;
    if (row.style.flex !== "1 1 auto") { row.style.flex = "1 1 auto"; row.style.minWidth = "0"; }
    if (row.style.cursor !== "default") row.style.cursor = "default"; // Steam shows a pointer here because the row copies on click
    if (guardedRow !== row) {
      unguardRow();
      for (const type of SWALLOWED) row.addEventListener(type, swallowRowClick);
      guardedRow = row;
    }
  }

  function unguardRow() {
    if (!guardedRow) return;
    for (const type of SWALLOWED) guardedRow.removeEventListener(type, swallowRowClick);
    guardedRow = null;
  }

  function remove() {
    clearTimeout(msgTimer);
    unguardRow();
    if (line?.parentElement) { line.parentElement.style.flex = ""; line.parentElement.style.minWidth = ""; line.parentElement.style.cursor = ""; }
    wrap?.remove();
    if (line) line.style.display = "";
    wrap = input = copyBtn = msgEl = line = null;
  }

  // Steam's line is a leaf div (dir="ltr") whose text is a link, next to the globe icon. Class names are hashed, so find it by that.
  function findLine() {
    for (const el of doc.querySelectorAll('div[dir="ltr"]')) {
      if (el.children.length === 0 && URLBAR_SCHEME_RE.test(el.textContent.trim()) && el.previousElementSibling?.querySelector("svg")) return el;
    }
    return null;
  }

  function sync() {
    if (line && !line.isConnected) remove(); // Steam rebuilt the bar or left the browser page
    if (!line) {
      line = findLine();
      if (!line) return;
      build();
    }
    if (wrap.parentElement !== line.parentElement) line.after(wrap); // Steam re-rendered the row without our box
    if (line.style.display !== "none") line.style.display = "none";
    stretchRow();
    if (doc.activeElement !== input && input.value !== pageUrl()) input.value = pageUrl();
  }

  const timer = setInterval(() => {
    try { sync(); } catch (e) { console.warn(TAG, "url bar", e); }
  }, 400);
  try { sync(); } catch (e) { console.warn(TAG, "url bar", e); }

  return () => {
    clearInterval(timer);
    remove();
    style.remove();
  };
}

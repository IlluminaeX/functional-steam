// Fix 3: a search box in Steam's Settings window. The labels of every settings page come from a ready-made list
// (settings-index.js), so results appear at once. A result opens its page and highlights the setting.
const SSEARCH_CSS = `
.fss-box { position: relative; margin: 0 12px 10px 4px; flex: 0 0 auto; }
.fss-input { width: 100%; height: 28px; box-sizing: border-box; padding: 0 28px 0 10px; font: inherit; font-size: 13px; color: inherit;
  background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14); border-radius: 8px; outline: none; }
.fss-input:focus { border-color: rgba(255,255,255,.4); background: rgba(255,255,255,.1); }
.fss-clear { position: absolute; right: 4px; top: 4px; width: 20px; height: 20px; padding: 0; display: none; align-items: center; justify-content: center;
  color: inherit; background: transparent; border: 0; border-radius: 6px; cursor: pointer; opacity: .7; font-size: 14px; line-height: 1; }
.fss-clear:hover { opacity: 1; background: rgba(255,255,255,.12); }
.fss-box.fss-has .fss-clear { display: flex; }
.fss-results { display: none; flex: 1 1 auto; min-height: 0; overflow-y: auto; margin: 0 8px 8px 0; }
.fss-searching .fss-results { display: block; }
.fss-item { padding: 6px 10px; margin-bottom: 2px; border-radius: 8px; cursor: pointer; }
.fss-item:hover { background: rgba(255,255,255,.1); }
.fss-item .fss-t { font-size: 13px; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fss-item .fss-p { font-size: 11px; opacity: .6; margin-top: 1px; }
.fss-note { padding: 8px 10px; font-size: 12px; opacity: .7; }
@keyframes fss-flash { 0%, 60% { box-shadow: 0 0 0 2px rgba(255,214,102,.9); background: rgba(255,214,102,.14); } 100% { box-shadow: 0 0 0 2px rgba(255,214,102,0); background: transparent; } }
.fss-hit { border-radius: 6px; animation: fss-flash 2.2s ease-out 1; }
`;

function watchSettingsSearch(doc) {
  const col = doc.querySelector(".PageListColumn");
  if (!col || col.children.length < 2) return () => {};
  const title = col.children[0];
  const list = col.children[1]; // Steam's page list; hidden while searching
  const win = doc.defaultView;
  const sleep = (ms) => new Promise((r) => win.setTimeout(r, ms));

  const style = doc.createElement("style");
  style.textContent = SSEARCH_CSS;
  doc.head.appendChild(style);

  const box = doc.createElement("div");
  box.className = "fss-box";
  const input = doc.createElement("input");
  input.className = "fss-input";
  input.type = "text";
  input.placeholder = "Search settings";
  input.spellcheck = false;
  input.autocomplete = "off";
  const clear = doc.createElement("button");
  clear.className = "fss-clear";
  clear.type = "button";
  clear.title = "Clear";
  clear.textContent = "×";
  box.append(input, clear);
  const results = doc.createElement("div");
  results.className = "fss-results";
  title.after(box);
  box.after(results);

  let stopped = false;

  // Steam's page entries: 40px rows with an icon and a label, inside the list.
  const navItems = () => [...list.children].filter((el) => el.textContent.trim());
  const pageLabel = (nav) => nav.textContent.trim();
  const content = () => doc.querySelector(".DialogContent_InnerWidth");
  const pageText = () => {
    const out = [];
    const c = content();
    if (!c) return out;
    const head = c.querySelector(".DialogHeader");
    for (const el of c.querySelectorAll("*")) {
      if (el.children.length || el === head) continue;
      const t = el.textContent.replace(/\s+/g, " ").trim();
      if (t.length >= 3 && t.length <= 200) out.push(t);
    }
    return [...new Set(out)];
  };

  // Wait until the page named `label` is shown and its content has stopped changing (pages fill in a little late).
  async function pageReady(label) {
    let last = -1;
    for (let i = 0; i < 30 && !stopped; i++) {
      await sleep(60);
      const head = content()?.querySelector(".DialogHeader")?.textContent.trim();
      const len = content()?.innerText.length ?? 0;
      if (head === label && len === last) return;
      last = len;
    }
  }

  // Ready-made labels, plus the page names as Steam shows them now (so a page added by an update is still found by name).
  function searchIndex() {
    const out = [];
    const pages = navItems().map(pageLabel);
    for (const page of new Set([...Object.keys(SSEARCH_INDEX), ...pages])) {
      out.push({ page, text: page });
      for (const text of SSEARCH_INDEX[page] ?? []) out.push({ page, text });
    }
    return out;
  }

  function render(query) {
    results.textContent = "";
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (e) => {
      const t = e.text.toLowerCase();
      return (t.startsWith(words[0]) ? 0 : t.includes(" " + words[0]) ? 1 : 2) * 1000 + Math.min(t.length, 999); // label starts first, long descriptions last
    };
    const hits = searchIndex().filter((e) => words.every((w_) => e.text.toLowerCase().includes(w_))).sort((a, b) => rank(a) - rank(b));
    if (!hits.length) {
      const n = doc.createElement("div");
      n.className = "fss-note";
      n.textContent = "No settings found";
      results.append(n);
      return;
    }
    for (const hit of hits.slice(0, 60)) {
      const row = doc.createElement("div");
      row.className = "fss-item";
      const t = doc.createElement("div");
      t.className = "fss-t";
      t.textContent = hit.text;
      t.title = hit.text;
      const p = doc.createElement("div");
      p.className = "fss-p";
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
    const c = content();
    const el = c && [...c.querySelectorAll("*")].find((e) => !e.children.length && e.textContent.replace(/\s+/g, " ").trim() === hit.text);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    const mark = el.parentElement || el;
    mark.classList.remove("fss-hit");
    void mark.offsetWidth;
    mark.classList.add("fss-hit");
    win.setTimeout(() => mark.classList.remove("fss-hit"), 2400);
  }

  function reset() {
    input.value = "";
    box.classList.remove("fss-has");
    col.classList.remove("fss-searching");
    list.style.display = "";
    results.textContent = "";
  }

  function onInput() {
    const q = input.value.trim();
    box.classList.toggle("fss-has", !!input.value);
    if (!q) return reset();
    col.classList.add("fss-searching");
    list.style.display = "none";
    render(q);
  }

  input.addEventListener("input", onInput);
  input.addEventListener("keydown", (e) => {
    e.stopPropagation(); // typing must not trigger Steam's own shortcuts
    if (e.key === "Escape") { e.preventDefault(); reset(); }
  });
  input.addEventListener("keyup", (e) => e.stopPropagation());
  input.addEventListener("keypress", (e) => e.stopPropagation());
  clear.addEventListener("mousedown", (e) => e.preventDefault());
  clear.addEventListener("click", () => { reset(); input.focus(); });

  return () => {
    stopped = true;
    col.classList.remove("fss-searching");
    list.style.display = "";
    box.remove();
    results.remove();
    style.remove();
    for (const el of doc.querySelectorAll(".fss-hit")) el.classList.remove("fss-hit");
  };
}

// Fix: a collection name too long for its card on the Collections page.
// Steam clips it; we find each title (a leaf div followed by a "(3 / 10)" style count div) and shrink it until it fits.
// Moved from the old "uncategorized-collection" plugin (fitLabels / watchLabels), logic unchanged.
function collectionTitles(doc) {
  const countRe = /\(\s*[\d\/ ]+\)\s*$/;
  const titles = [];
  doc.querySelectorAll("div").forEach((el) => {
    const count = el.nextElementSibling;
    if (el.children.length === 0 && el.textContent.trim() && count && countRe.test(count.textContent.trim())) titles.push(el);
  });
  return titles;
}

function fitLabels(doc) {
  collectionTitles(doc).forEach((el) => {
    // reset first, so a name that now fits (or a wider window) goes back to Steam's own size
    el.style.fontSize = "";
    el.style.letterSpacing = "";
    const limit = Math.min(el.clientWidth, el.parentElement?.clientWidth ?? Infinity);
    if (el.scrollWidth <= limit) return;
    el.style.letterSpacing = "0px"; // first try: just tighten the letters
    if (el.scrollWidth <= limit) return;
    const size = parseFloat(getComputedStyle(el).fontSize);
    el.style.fontSize = `${Math.floor(size * (limit / el.scrollWidth))}px`; // then shrink the font
  });
}

// Re-fit whenever the page changes (one pass per animation frame). Returns a function that stops watching
// and puts every title back to Steam's own size.
function watchLabels(doc) {
  let queued = false;
  let stopped = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    doc.defaultView.requestAnimationFrame(() => {
      queued = false;
      if (!stopped) fitLabels(doc);
    });
  });
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
  fitLabels(doc);
  return () => {
    stopped = true;
    observer.disconnect();
    collectionTitles(doc).forEach((el) => {
      el.style.fontSize = "";
      el.style.letterSpacing = "";
    });
  };
}

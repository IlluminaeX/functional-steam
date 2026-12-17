// Entry point. Every fix is a feature file in src/ that exposes start(doc) -> stop(); add it to FEATURES below
// (and to the file list in build.mjs). Each Steam window gets every feature once; a window that was recreated
// (new document) gets them again.
const FEATURES = [watchLabels, watchUrlBar, watchBpmReturn, watchBpmSettingsSearch, watchBpmSearchButton, watchBpmKeyboardWidth, watchControllerBattery];
const SETTINGS_FEATURES = [watchSettingsSearch]; // only for Steam's Settings window

const watching = new Map(); // window instance -> { doc, stops: [] }
let timer;

function attachWindows() {
  attach(steamWindows(), FEATURES);
  attach(settingsWindows(), SETTINGS_FEATURES);
}

// Attach each feature to each listed window, and forget windows (of this kind) that are gone.
function attach(current, features) {
  for (const { key, doc } of current) {
    const entry = watching.get(key);
    if (entry && entry.doc === doc) continue;
    entry?.stops.forEach((stop) => stop());
    // a feature that throws must not stop the others: catch per feature
    const stops = doc.body
      ? features.map((start) => {
          try {
            return start(doc);
          } catch (e) {
            console.warn(TAG, start.name, e);
            return () => {};
          }
        })
      : [];
    watching.set(key, { doc, stops, features });
  }
  for (const [key, entry] of watching) {
    if (entry.features !== features || current.some((window_) => window_.key === key)) continue;
    entry.stops.forEach((stop) => stop());
    watching.delete(key);
  }
}

function start() {
  timer = setInterval(() => {
    if (!w.SteamUIStore) return; // Steam's UI is not ready yet
    try {
      attachWindows();
      // the observer reacts to changes; this also catches size changes (a resized window changes what fits)
      for (const { doc, features } of watching.values()) if (features === FEATURES && doc?.body) fitLabels(doc);
    } catch (e) {
      console.warn(TAG, e);
    }
  }, 1000);
}

function stop() {
  if (timer) clearInterval(timer);
  for (const entry of watching.values()) entry.stops.forEach((stop) => stop());
  watching.clear();
}

exports.default = async function () {
  if (w.__functionalSteamStop) w.__functionalSteamStop(); // plugin reloaded: drop the old instance first
  w.__functionalSteamStop = stop;
  start();
  console.log(TAG, "started");
};

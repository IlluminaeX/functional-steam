// Fix 4: Big Picture shows a black, empty screen when you Alt+Tab back to it while a game is running.
// While a game runs Steam keeps the Big Picture window on its "game running" page (/apprunning), which is fully
// transparent so the game can show through. Alt+Tab to the window itself and there is nothing behind it: black.
// Fix: a few seconds after the game starts (the window is behind the game, so nobody sees it) go back to the page you
// were on before, so it is already drawn when you Alt+Tab back. Also on window focus, as a fallback.
const BPM_RUNNING_PAGE = "/apprunning";
const BPM_MIN_RUNNING_MS = 3000;

function watchBpmReturn(doc) {
  const win = doc.defaultView;
  const inst = w.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance;
  if (!win || !inst || inst.m_BrowserWindow?.document !== doc) return () => {}; // only the Big Picture window
  let lastPage = "/library/home";
  let runningSince = 0;
  let leftFor = 0; // the running period we already left
  const here = () => inst.m_history?.location;
  const running = () => (here()?.pathname || "").startsWith(BPM_RUNNING_PAGE);

  const track = () => {
    try {
      const loc = here();
      if (!loc) return;
      if (running()) {
        if (!runningSince) runningSince = Date.now();
        // leave the transparent page early, while the game is in front, so the page is already drawn when you Alt+Tab back
        else if (leftFor !== runningSince && Date.now() - runningSince >= BPM_MIN_RUNNING_MS) {
          leftFor = runningSince;
          inst.m_history.push(lastPage);
        }
      } else {
        runningSince = 0;
        if (loc.pathname && loc.pathname !== "/") lastPage = loc.pathname + (loc.search || "");
      }
    } catch (e) {
      console.warn(TAG, "bpm-return", e);
    }
  };
  const leaveRunningPage = () => {
    try {
      track();
      if (running() && runningSince && Date.now() - runningSince >= BPM_MIN_RUNNING_MS) inst.m_history.push(lastPage);
    } catch (e) {
      console.warn(TAG, "bpm-return", e);
    }
  };

  const timer = setInterval(track, 500);
  win.addEventListener("focus", leaveRunningPage);
  doc.addEventListener("visibilitychange", leaveRunningPage);
  track();
  return () => {
    clearInterval(timer);
    win.removeEventListener("focus", leaveRunningPage);
    doc.removeEventListener("visibilitychange", leaveRunningPage);
  };
}

export type ScreenMode = "enter" | "exit" | "show-steps" | "installed";

/** Safari before 16.4 has these methods only under WebKit's names, and they return nothing. */
interface WebKitDocument extends Document { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?(): void; onwebkitfullscreenchange?: (() => void) | null; onwebkitfullscreenerror?: (() => void) | null }
interface Root { requestFullscreen?(options: FullscreenOptions): Promise<void>; webkitRequestFullscreen?(): void }
const INSTALLED = "(display-mode: standalone), (display-mode: fullscreen)";
const page = (): WebKitDocument => document, root = (): Root => document.documentElement;
const filled = () => page().fullscreenElement ?? page().webkitFullscreenElement;

export function screenMode(): ScreenMode {
  // A page that fills the screen by itself also matches display-mode: fullscreen, so its element is asked first.
  if (filled()) return "exit";
  if (globalThis.matchMedia?.(INSTALLED).matches || ("standalone" in navigator && navigator.standalone === true)) return "installed";
  const e = root(), d = page();
  return (d.fullscreenEnabled && e.requestFullscreen) || (d.webkitFullscreenEnabled && e.webkitRequestFullscreen) ? "enter" : "show-steps";
}

/** Call it straight from a tap. False when the browser refused to open fullscreen. */
export async function toggleFullscreen(): Promise<boolean> {
  const d = page(), e = root(), leaving = !!filled();
  try {
    if (leaving) await (d.fullscreenElement && d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
    else if (d.fullscreenEnabled && e.requestFullscreen) await e.requestFullscreen({ navigationUI: "hide" });
    else if (d.webkitFullscreenEnabled && e.webkitRequestFullscreen) e.webkitRequestFullscreen();
    else return false;
    return true;
  } catch { return leaving; }
}

let display: MediaQueryList | undefined;
export function setScreenListener(show: (refused: boolean) => void) {
  const d = page(), changed = () => show(false), refused = () => show(true);
  d.onfullscreenchange = d.onwebkitfullscreenchange = changed;
  d.onfullscreenerror = d.onwebkitfullscreenerror = refused;
  if (display) display.onchange = null;
  display = globalThis.matchMedia?.(INSTALLED);
  if (display) display.onchange = changed;
}

export const installSteps = () => "standalone" in navigator || /iPhone|iPad|iPod/.test(navigator.userAgent)
  ? "in Safari tap Share → Add to Home Screen. Turn on Open as Web App if shown, tap Add, then open Cabin Racer from its icon."
  : "in your browser menu, tap Install app or Add to Home screen. Then launch Cabin Racer from its icon.";

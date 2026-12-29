import type { Controls } from "./input";

interface Game { controls: Pick<Controls, "onMap" | "pads" | "padOf">; split: () => boolean; open: (rider?: number) => void; hint: () => void }
const L3 = 10, SAME_PRESS = 140;
const holdingL3 = (p: Gamepad) => p.buttons[L3]?.pressed || p.buttons[L3]?.value > 0.5;

/** Safari on the Mac maps the PS button but omits the separate touchpad click. A helper on this Mac reports it, with a token for the controller that lasts as long as the connection, and `.multi` when the Mac has more than one: the browser may not list them all.
 * The token says nothing about the browser's own list of controllers, so with two of them a rider links theirs once: hold L3 and click the touchpad, which also opens their map. */
export function connectTouchpad({ controls, split, open, hint: show }: Game) {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):8791$/.test(location.origin) || !/Safari\//.test(navigator.userAgent) || /Chrome\//.test(navigator.userAgent)) return;
  const linked = new Map<string, number>(), heard = new Set<string>();
  const hint = () => { if (controls.padOf(0) || controls.padOf(1)) show(); };
  const forget = () => { linked.clear(); heard.clear(); };
  const lastWeb = [-Infinity, -Infinity], lastNative = [-Infinity, -Infinity];
  const toggle = (rider: number | undefined, mine: number[], other: number[]) => {
    const now = mine[rider ?? 0] = performance.now();
    if (now - other[rider ?? 0] > SAME_PRESS) open(rider);
  };
  controls.onMap = rider => toggle(rider, lastWeb, lastNative);
  const riderOf = (pad: number | undefined) => pad === undefined ? -1 : [0, 1].findIndex(i => controls.padOf(i)?.index === pad);
  const pairHeldPad = (token: string, pads: Gamepad[]) => {
    const held = pads.filter(holdingL3).map(p => p.index), known = linked.get(token);
    if (known !== undefined && (!held.length || held.includes(known))) return known;
    const only = held.length === 1 ? held[0] : undefined, clash = [...linked].filter(([t, p]) => t === token || p === only);
    if (only !== undefined && !clash.length && riderOf(only) >= 0) { linked.set(token, only); return only; }
    for (const [t] of clash) linked.delete(t);
  };
  const click = (id: string) => {
    if (!split()) return toggle(undefined, lastNative, lastWeb);
    const [, token, l3, multi] = /^([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.([01])(\.multi)?$/i.exec(id) ?? [];
    if (id && !token) return hint();
    if (token) heard.add(token);
    const pads = controls.pads(), paired = token && l3 === "1" ? pairHeldPad(token, pads) : linked.get(token ?? "");
    const rider = riderOf(paired ?? (!multi && pads.length === 1 && heard.size < 2 ? pads[0].index : undefined));
    if (rider < 0) hint(); else toggle(rider, lastNative, lastWeb);
  };
  let source: EventSource | null = null;
  const disconnect = () => { source?.close(); source = null; forget(); };
  const sync = () => {
    if (document.hidden || !document.hasFocus()) return disconnect();
    if (source) return;
    source = new EventSource("/controller/map");
    source.onopen = forget;
    source.onmessage = event => {
      if (event.data === "map" && document.hasFocus() && !document.hidden) click(event.lastEventId);
    };
  };
  window.addEventListener("gamepadconnected", forget);
  window.addEventListener("gamepaddisconnected", forget);
  window.addEventListener("focus", sync);
  window.addEventListener("pageshow", sync);
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("blur", disconnect);
  document.addEventListener("visibilitychange", sync);
  sync();
}

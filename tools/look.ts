/** What a running game sees of the controller, printed when it changes: `bun tools/look.ts [seconds] [script to run first]`. Needs a Chrome started with --remote-debugging-port=9333. */
const tabs = await (await fetch("http://localhost:9333/json/list")).json() as { url: string; type: string; webSocketDebuggerUrl: string }[], tab = tabs.find(t => t.type === "page" && t.url.includes("Racer")); if (!tab) throw new Error("the game is not open");
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let n = 0;
const run = (expression: string) => new Promise<unknown>(ok => { const id = ++n, hear = (e: MessageEvent) => { const m = JSON.parse(String(e.data)); if (m.id !== id) return; ws.removeEventListener("message", hear); ok(m.result?.result?.value ?? m.result?.exceptionDetails?.exception?.description); }; ws.addEventListener("message", hear); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, userGesture: true, returnByValue: true } })); });
if (process.argv[3]) console.log(await run(process.argv[3]));
let was: unknown = ""; for (let i = 0; i < +(process.argv[2] ?? 5) * 5; i++) {
  const s = await run("JSON.stringify({pads:[...navigator.getGamepads()].filter(Boolean).map(p=>({id:p.id,map:p.mapping,on:p.connected,down:p.buttons.flatMap((b,i)=>b.value>.1?[i]:[]),axes:p.axes.map(a=>+a.toFixed(1))})),kinds:window.cabinRacer?.controls.kinds,want:window.cabinRacer?.set.controls,mode:window.cabinRacer?.mode,focus:document.hasFocus(),shown:document.visibilityState})");
  if (s !== was) console.log(i / 5, s); was = s; await Bun.sleep(200);
}
process.exit(0);
export {};

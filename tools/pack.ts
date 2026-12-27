import { TIPS } from "../src/lines";
export const root = import.meta.dir + "/..";
export const text = (f: string) => Bun.file(`${root}/${f}`).text();
export const bytes = async (f: string) => Buffer.from(await Bun.file(`${root}/${f}`).arrayBuffer());
const names = (glob: string, folder: string) => [...new Bun.Glob(glob).scanSync(`${root}/${folder}`)].sort();

export async function bundle(entry: string, hosted: boolean) {
  const built = await Bun.build({ entrypoints: [`${root}/${entry}`], minify: true, target: "browser", define: { HOSTED: String(hosted) } });
  if (!built.success) { console.error(built.logs); process.exit(1); }
  return (await built.outputs[0].text()).replaceAll("</script", "<\\/script");
}
export const PARTS = [["world", "assets/world.bin"], ["hahns", "assets/hahns.bin"], ["sand", "assets/sand.bin"], ["park", "assets/park.bin"], ["valley", "assets/valley.bin"], ["real", "src/real.bin"], ["kit", "assets/cabin.bin"]] as const;
export const data = (id: string, value: unknown) => `<script type="application/json" id="${id}">${JSON.stringify(value).replaceAll("<", "\\u003c")}</script>`;
const mp3s = async (folder: string) => Object.fromEntries(await Promise.all(names("*.mp3", folder).map(async f => [f.slice(0, -4), await bytes(`${folder}/${f}`)] as const)));

export async function recordings() {
  const bank: { audio: Record<string, string>; credits: unknown } = await Bun.file(root + "/assets/recordings.json").json();
  const sounds: Record<string, Buffer> = { ...Object.fromEntries(Object.entries(bank.audio).map(([id, b64]) => [id, Buffer.from(b64, "base64")])), ...await mp3s("assets/sounds") };
  return { sounds, credits: bank.credits, voices: await mp3s("assets/voices"), radio: await Bun.file(root + "/assets/radio.json").json() as { id: string }[] };
}
export async function previews(put: (picture: Buffer, name: string) => string) {
  const bounds: Record<string, object> = JSON.parse(await text("src/previews/bounds.json"));
  return Object.fromEntries(await Promise.all(names("*-map.webp", "src/previews").map(async f => {
    const id = f.slice(0, -9), view = async (name: string) => put(await bytes(`src/previews/${name}.webp`), name);
    if (!bounds[id]) throw Error("Missing map bounds for " + id);
    const routes = id === "real" ? { road: await view("real-road"), trail: await view("real-trail") } : undefined;
    return [id, { scene: await view(id), map: await view(id + "-map"), routes, ...bounds[id] }] as const;
  })));
}
export const fill = (page: string, pieces: Record<string, string>) => Object.entries(pieces).reduce((all, [place, piece]) => {
  if (!all.includes(place)) throw Error("No place for " + place);
  return all.replace(place, () => piece);
}, page);
export const shell = async (css: string, body: string, js: string) => fill(await text("src/page.html"), { "/*CSS*/": css + await text("src/style.css"), "/*TIPS*/[]": JSON.stringify(TIPS), "<!--DATA-->": body, "/*JS*/": js });

if (import.meta.main) {
  const entry = process.argv[2] ?? "src/main.ts", out = process.argv[3] ?? "Cabin Racer.html";
  const b64 = async (f: string) => (await bytes(f)).toString("base64"), all = (files: Record<string, Buffer>) => Object.fromEntries(Object.entries(files).map(([id, b]) => [id, b.toString("base64")]));
  const tom = (await Bun.file(root + "/assets/tom.jpg").exists()) ? `--tom:url(data:image/jpeg;base64,${await b64("assets/tom.jpg")});` : "";
  const css = `:root{--album:url(data:image/webp;base64,${await b64("src/album.webp")});--picture:url(data:image/webp;base64,${await b64("src/title.webp")});${tom}}`;
  const parts = (await Promise.all(PARTS.map(async ([id, f], i) => `<script type="text/plain" id="${id}">${await b64(f)}</script><script>L(${((i + 1) / PARTS.length) * 0.5})</script>`))).join("");
  const { sounds, voices, credits, radio } = await recordings();
  const page = await shell(css, parts + data("voices", all(voices)) + data("recordings", all(sounds)) + data("recording-credits", credits) + data("radio", radio) + data("previews", await previews(b => b.toString("base64"))), await bundle(entry, false));
  await Bun.write(`${root}/${out}`, page); console.log(out, (page.length / 1048576).toFixed(2), "MB");
}

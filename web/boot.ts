import { collect, type Download } from "../src/load";

export interface Boot { files: Download[]; pictureVars: Record<string, string>; game: string }
const { files, pictureVars, game }: Boot = JSON.parse(document.getElementById("boot")!.textContent!);
const blobs = await collect(files, "Fetching the snow");
const here = new Map(files.map((f, i) => [f.url, URL.createObjectURL(blobs[i])]));
for (const id of ["previews", "recordings"]) {
  const list = document.getElementById(id)!;
  list.textContent = list.textContent!.replace(/"(\/assets\/[^"]+)"/g, (all, url: string) => here.has(url) ? `"${here.get(url)}"` : all);
}
for (const [name, url] of Object.entries(pictureVars)) document.documentElement.style.setProperty(name, `url("${here.get(url)}")`);
await import(here.get(game)!);

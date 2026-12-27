/** Render the field guide, equipment and award icons from the game models. Run in the project with bun tools/pictures.mjs. */
import { chromium } from "playwright-core";
const built = await Bun.build({entrypoints:["tools/gallery.ts"],target:"browser",minify:true});
if(!built.success) throw Error(built.logs.join("\n"));
const code=Buffer.from(await built.outputs[0].arrayBuffer()).toString("base64");
const bytes=Buffer.from(Bun.gunzipSync(new Uint8Array(await Bun.file("assets/cabin.bin").arrayBuffer()))).toString("base64");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist"]});
try {
  const page=await browser.newPage();
  const data=await page.evaluate(async ({code,bytes})=>(await import("data:text/javascript;base64,"+code)).gallery(bytes),{code,bytes});
  if(!data.startsWith("data:image/webp;")) throw Error("WebP unavailable");
  const out=Buffer.from(data.split(",")[1],"base64");
  if(out.length<30000) throw Error("Empty sheet");
  await Bun.write("src/album.webp",out);console.log(out.length,"bytes in src/album.webp");
} finally {await browser.close()}

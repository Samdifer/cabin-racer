// Reference views of the site from CalTopo and Google Maps. For looking at only; nothing here ships in the game.
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const at = "40.784977,-106.976053";
const views: [string, string][] = [
  ["caltopo", "https://caltopo.com/map.html#ll=40.78498,-106.97605&z=14&b=mbt&o=r&n=0.4"],
  ["google-satellite", `https://www.google.com/maps/@${at},1900m/data=!3m1!1e3`],
  ["google-near", `https://www.google.com/maps/@${at},320m/data=!3m1!1e3`],
  ["google-tilt", `https://www.google.com/maps/@40.7785,-106.976053,700a,35y,0h,65t/data=!3m1!1e3`],
  ["google-terrain", `https://www.google.com/maps/@${at},14z/data=!5m1!1e4`],
];
const pick = process.argv.slice(2);
await Promise.all(views.filter(v => !pick.length || pick.includes(v[0])).map(async ([n, u]) => {
  const p = await b.newPage({ viewport: { width: 1300, height: 1000 } });
  await p.goto(u, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(e => console.log(n, String(e)));
  await p.waitForTimeout(12000);
  await p.screenshot({ path: `geo/raw/${n}.png`, timeout: 20000 }).catch(e => console.log(n, String(e)));
  console.log(n, await p.title());
}));
await b.close();

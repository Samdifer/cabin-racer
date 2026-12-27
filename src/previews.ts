import { drawDot, type Dot, el } from "./ui";
import { type Level } from "./levels";

interface Card { scene: string; map: string; routes?:Record<string,string>; x: number; z: number; width: number; depth: number }
function image(url: string, name: string) {
  const img = new Image();
  img.decoding = "async";
  img.alt = name; img.src = url.startsWith("blob:") ? url : "data:image/webp;base64," + url;
  return img;
}

/** Saved camera views and maps. Browsing never touches a survey or a 3D scene. */
export class Previews {
  readonly ready: Promise<void>;
  readonly backdrop = el("div", {class:"postcard"});
  readonly whole = el("div",{class:"whole thumbnail"});
  private caption = el("h2", {});
  private cards = new Map<string,{image:HTMLImageElement; map:HTMLImageElement; data:Card}>();
  private current = "";

  constructor(first: string) {
    const cards: Record<string,Card> = JSON.parse(document.getElementById("previews")!.textContent!);
    for (const id of [first,...Object.keys(cards).filter(k=>k!==first)]) {
      const data = cards[id];
      if (!data) continue;
      const scene = image(data.scene,""), chart = image(data.map,"Course map");
      this.cards.set(id,{image:scene,map:chart,data});
      for (const [route,url] of Object.entries(data.routes??{})) this.cards.set(id+"-"+route,{image:scene,map:image(url,"Course map"),data});
    }
    this.ready = Promise.all([...this.cards.values()].flatMap(card => [card.image.decode(),card.map.decode()])).then(()=>{});
    this.backdrop.append(this.caption);
  }
  select(level: Level) {
    const key=level.route && level.route!=="circuit" ? level.id+"-"+level.route : level.id;
    const card = this.cards.get(key);
    this.current = key;
    this.backdrop.dataset.track = level.id;
    this.caption.textContent = level.name;
    this.backdrop.replaceChildren(...(card ? [card.image] : []),this.caption);
    this.whole.replaceChildren(...(card ? [card.map] : []));
  }
  get bounds() { return this.cards.get(this.current)!.data; }
  chart(dots: Dot[]) {
    const card = this.cards.get(this.current), c = document.createElement("canvas");
    c.className = "guideMap";
    if (!card) return c;
    const {map,data} = card;
    const draw = () => {
      c.width = map.naturalWidth; c.height = map.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(map,0,0);
      for (const dot of dots) {
        const x = c.width * (dot.x-data.x)/data.width, z = c.height * (dot.z-data.z)/data.depth;
        const size = c.width / 460;
        ctx.setTransform(size,0,0,size,x,z); drawDot(ctx,0,0,dot);
      }
    };
    if (map.complete && map.naturalWidth) draw(); else map.addEventListener("load",draw,{once:true});
    return c;
  }
}

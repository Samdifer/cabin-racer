import * as THREE from "three";
import { birdPortrait, KINDS } from "../src/birds";
import { mammal } from "../src/wildlife";
import { saddleHorse } from "../src/horse";
import { bison } from "../src/buffalo";
import { calf } from "../src/calf";
import { campPortrait } from "../src/icefishers";
import { FISH } from "../src/fishing";
import { sledShape } from "../src/figure";
import { Kit } from "../src/kit";
import { hoop } from "../src/rings";
import { conifer, house } from "../src/props";
import { Build } from "../src/build";
import { columns, rows, plates, equipmentNames } from "../src/gear";
import { snapshot } from "../src/portraits";
import { equipment } from "./equipment";

function subject(name: string, kit: Kit) {
  const bird = KINDS.find(k => k.name === name), fish = FISH.indexOf(name);
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .55 });
  const add = (geometry: THREE.BufferGeometry) => group.add(new THREE.Mesh(geometry, material));
  const item = equipmentNames.find(k=>k===name);
  if (item) {
    const geometry = equipment(item);
    if (!geometry.hasAttribute("color")) material.vertexColors = false;
    if (item === "points") material.color.setHex(0xffc338);
    add(geometry);
  }
  else if (name === "Aspen") add(sledShape(name, kit, 0xf24024, 0x151921));
  else if (name === "Gold ring") {
    add(hoop(1,.25,0xffb325).rotateY(-.5));
    material.color.setHex(0xffd543);
  } else if (name === "Lodge") {
    const cabin = new Build();
    house(cabin, 11, 9, 0xd03129, 0xb27c4b);
    add(cabin.geometry().rotateY(Math.PI));
    add(conifer(0).translate(8,0,1));
  } else if (name === "cooler" || name === "rack") add(campPortrait(name));
  else if (bird) birdPortrait(bird).forEach(add);
  else if (fish >= 0 || name === "Biscuit") add(campPortrait(fish));
  else if (name === "Moose calf") add(calf());
  else if (name === "Bison") add(bison());
  else {
    const animal = name === "Horse" ? saddleHorse() : mammal(name === "Moose" ? "moose" : name === "Black bear" ? "bear" : "antelope", 1);
    animal.pose(0,0,0,0,0,1,1,.12);
    for (const mesh of animal.meshes) { mesh.material = material; group.add(mesh); }
  }
  const gear = name === "Aspen" || name === "Lodge" || name === "rack" || name === "cooler";
  if (!item) group.rotation.set(gear ? -.39 : bird?.at === "sky" ? .55 : -.14, fish >= 0 ? 1.43 : bird?.at === "sky" ? .5 : bird || gear ? .68 : .99, 0);
  return { group, material };
}


export function gallery(bytes: string) {
  const kit = new Kit(Uint8Array.from(atob(bytes), n=>n.charCodeAt(0)).buffer);
  const renderer = new THREE.WebGLRenderer({alpha:true});
  const sheet = document.createElement("canvas"), w=336, h=238;
  sheet.width=columns*w; sheet.height=rows*h;
  const c = sheet.getContext("2d")!;
  c.imageSmoothingQuality="high";
  for (const [i, name] of plates.entries()) {
    const { group, material } = subject(name,kit);
    const image=snapshot(renderer,group,material);
    c.drawImage(image,i%columns*w,Math.floor(i/columns)*h,w,h);
  }
  renderer.dispose();
  return sheet.toDataURL("image/webp",.94);
}

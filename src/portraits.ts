import * as THREE from "three";
import { person } from "./figure";
import type { Look } from "./rider";

export function snapshot(renderer: THREE.WebGLRenderer, group: THREE.Group, material: THREE.Material) {
  const scene = new THREE.Scene(), w = 480, h = 340;
  const sun = new THREE.DirectionalLight(0xffeed8, 2.5), rim = new THREE.DirectionalLight(0xffb15b, 2.8);
  sun.position.set(-4,6,-4); rim.position.set(3,3,4);
  scene.add(group, new THREE.HemisphereLight(0xfffbff, 0x99bee0, 1.85), sun, rim);
  const bounds = new THREE.Box3().setFromObject(group), size = bounds.getSize(new THREE.Vector3());
  group.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
  const scale = Math.max(size.x / w, size.y / h) * .56;
  const camera = new THREE.OrthographicCamera(-w*scale,w*scale,h*scale,-h*scale,.1,100);
  camera.position.z = -40; camera.lookAt(0,0,0);
  const before = renderer.getRenderTarget(), clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const target = new THREE.WebGLRenderTarget(w,h,{ colorSpace: THREE.SRGBColorSpace, samples: 2 });
  const pixels = new Uint8Array(w*h*4);
  try {
    renderer.setRenderTarget(target); renderer.setClearColor(0,0); renderer.clear();
    renderer.render(scene,camera);
    renderer.setRenderTarget(before);
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
  } finally {
    renderer.setRenderTarget(before); renderer.setClearColor(clear,alpha); target.dispose();
    group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); });
    material.dispose();
  }
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const c = canvas.getContext("2d")!, result = c.createImageData(w,h);
  for (let y = 0; y < h; y++) result.data.set(pixels.subarray(y*w*4,(y+1)*w*4), (h-1-y)*w*4);
  c.putImageData(result,0,0);
  return canvas;
}

/** The character can change, so only its picture needs the current rider's outfit. */
export function portraits(renderer: () => THREE.WebGLRenderer) {
  const cache = new Map<string,string>();
  return (name: string, look: Look) => {
    const key = JSON.stringify(look);
    let url = cache.get(key);
    if (!url) {
      const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.55});
      group.add(new THREE.Mesh(person(look,"stand"),material)); group.rotation.set(-.10,.35,0);
      url = snapshot(renderer(),group,material).toDataURL();
      if (cache.size >= 8) cache.delete(cache.keys().next().value!);
      cache.set(key,url);
    }
    const image = document.createElement("img"); image.alt = name; image.src = url; image.draggable = false;
    return image;
  };
}
export type Portrait = ReturnType<typeof portraits>;

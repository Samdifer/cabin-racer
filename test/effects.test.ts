import { expect, test } from "bun:test";
import * as THREE from "three";
import { Fx } from "../src/fx";
import { N, SQUARE, type World } from "../src/world";

const flat = { ...SQUARE, h: new Float32Array(N*N) } as World;
test("expired powder drops out of the draw without skipping or duplicating the next puff",()=>{
  const effects = new Fx(flat);
  const points = effects.group.children.find(o => o instanceof THREE.Points) as THREE.Points;
  for(const [x,t] of [[4,1],[6,.2],[8,.7],[10,.1]]) effects.puff(x,2,0,0,0,0,1,t);
  effects.update(.3);
  const g = points.geometry;
  expect(g.drawRange.count).toBe(2);
  expect(g.attributes.position.getX(0)).toBe(4);
  expect(g.attributes.position.getX(1)).toBe(8);
  effects.update(.45);
  expect(g.drawRange.count).toBe(1);
  effects.update(.3);
  expect(points.visible).toBe(false);
  effects.puff(15,5,0,0,0,0,1,.8,3.1);
  effects.update(.1);
  expect(points.visible).toBe(true);
  expect(g.drawRange.count).toBe(1);
  expect(g.attributes.position.getX(0)).toBe(15);
});
test("a volley leaves no expanding rings, debris or powder drawing after it settles",()=>{
  const effects = new Fx(flat);
  for(let i=0;i<64;i++) effects.burst(i,1,-3,18,.9);
  effects.update(.05);
  expect(effects.group.children.filter(o=>o.visible)).toHaveLength(3);
  for(let i=0;i<45;i++) effects.update(.1);
  expect(effects.group.children.filter(o=>o.visible)).toHaveLength(0);
});

import * as THREE from "three";
import { Build } from "../src/build";
import { conifer } from "../src/props";
import { starShape } from "../src/tree";
import { type equipmentNames } from "../src/gear";
import { snowball } from "../src/fx";

const black=0x161f28, grey=0x44516a, metal=0xabbcd1, white=0xf5f6ec, red=0xd52b22, orange=0xf28417;
const cocoa=0x5a2d18, blue=0x1394a0, ice=0x66edff, gold=0xffc11a, wood=0x96502f;
export function equipment(item: typeof equipmentNames[number]): THREE.BufferGeometry {
  const b=new Build();
  switch(item) {
    case "binoculars":
      b.box(0,.7,0,2.4,.54,.84,black,true).round(0,.6,0,.38,.38,.78,10,grey);
      for(const x of [-.93,.93]){
        b.round(x,0,0,.53,.53,.72,12,black).round(x,.24,0,.55,.55,.14,12,red)
          .round(x,.6,0,.75,.75,1.35,12,black).round(x,1.12,0,.79,.79,.52,12,grey)
          .round(x,1.82,0,.82,.82,.38,12,black).round(x,2.2,0,.66,.66,.05,12,blue)
          .round(x,2.25,0,.48,.48,.04,12,ice).round(x+.14,2.29,.2,.16,.16,.04,8,white);
      }
      return b.geometry().rotateX(-.78).rotateY(-.35).rotateZ(.13);
    case "flashlight":
      b.round(0,0,0,.62,.62,.35,12,black).round(0,.35,0,.54,.54,2.18,12,orange)
        .round(0,.58,0,.57,.57,1.3,12,grey).round(0,2.36,0,.62,1, .54,12,black)
        .round(0,2.9,0,1,1,.7,12,orange).round(0,3.6,0,1,1,.22,12,black)
        .round(0,3.82,0,.82,.82,.08,12,gold).round(0,3.9,0,.65,.65,.04,12,0xfff9c4)
        .round(0,3.94,0,.33,.33,.03,12,white).box(0,1.74,-.54,.42,.42,.24,red);
      for(let i=0;i<4;i++)b.round(0,.7+i*.29,0,.61,.61,.09,12,black);
      return b.geometry().rotateX(-.54).rotateZ(.93).rotateY(-.18);
    case "saw":
      b.box(-1.76,.16,0,.48,1.65,.5,orange,true).box(-2.94,.22,0,.42,1.48,.52,red)
        .box(-2.34,1.48,0,1.52,.42,.52,orange,true).box(-2.34,0,0,1.56,.42,.52,orange)
        .box(.4,.59,0,3.76,.72,.2,metal).box(.4,1.26,0,3.76,.22,.24,white);
      for(let i=0;i<9;i++)b.bar([-1.4+i*.42,.27,0],[-1.11+i*.42,.7,0],.3,.18,metal);
      return b.geometry().rotateZ(-.36).rotateY(-.28);
    case "jig": case "lake": case "deep": {
      const tier=["jig","lake","deep"].indexOf(item), accent=[orange,blue,red][tier], l=3.4+tier*.86;
      b.round(0,0,0,.31,.31,1.96,10,wood).round(0,.28,0,.33,.33,.7,10,black)
        .round(0,1.8,0,.34,.34,.42,10,accent).round(0,2.2,0,.21,.1,l,8,accent)
        .box(.53,1.1,0,1.11,.28,.38,black).box(.91,.76,0,1.04,.98,.7,grey,true)
        .box(.9,.86,-.42,.74,.74,.19,accent).box(1.02,1,-.6,.46,.22,.2,black)
        .box(1.25,1,-.8,.28,.32,.22,metal);
      for(let i=0;i<=tier+1;i++)b.round(0,2.35+i*(l-.3)/(tier+1),0,.23,.23,.14,8,gold);
      b.bar([.95,1.72,0],[.06,l+2.25,0],.045,.045,white)
        .bar([.06,l+2.25,0],[1.32,l+.82,0],.06,.06,white)
        .round(1.36,l+.51,0,.25,.28,.46,9,red).round(1.36,l+.35,0,.14,.25,.18,9,white);
      return b.geometry().rotateZ(.67).rotateY(-.26);
    }
    case "boots":
      for(const side of [-1,1]){
        b.at(side*.96,0,side*.25,side*-.13).box(0,0,-.22,1.56,.34,2.4,black)
          .box(0,.32,-.22,1.46,.61,2.32,grey).box(0,.93,.23,1.4,1.04,1.38,orange)
          .box(0,1.94,.23,1.56,.28,1.53,black,true);
        for(let k=0;k<3;k++)b.box(0,.85+k*.35,-.57,1.1,.15,.36,metal);
      }
      return b.geometry().rotateY(.45).rotateX(-.4);
    case "skis":
      for(const s of [-1,1]){
        b.at(s*.66,0,0).box(0,0,0,.9,.2,6,red,true).box(0,.2,0,.22,.12,5.9,white)
          .bar([0,.14,-2.97],[0,.91,-3.76],.9,.23,red).box(0,.34,-.36,.87,.52,.62,black,true)
          .box(0,.34,.96,.87,.59,.52,grey,true).box(0,.25,2.4,.8,.15,.5,black);
      }
      return b.geometry().rotateX(-1.18).rotateZ(.75);
    case "logs":
      for(const [x,z] of [[-.7,.45],[.7,.45],[0,-.78]]){
        b.round(x,0,z,.67,.67,3,10,wood).round(x,3,z,.56,.56,.1,10,0xeabe7e)
          .round(x,3.1,z,.3,.3,.04,9,0xbb8047);
      }
      return b.geometry().rotateX(-.6).rotateZ(.75);
    case "cocoa":
      b.round(0,0,0,1.02,1.1,.24,14,white).round(0,.24,0,1.1,1.24,1.86,14,red).round(0,.92,0,1.22,1.25,.4,14,white)
        .round(0,2.1,0,1.3,1.3,.22,14,white).round(0,2.32,0,1.08,1.08,.05,14,cocoa)
        .box(1.55,.5,0,.72,.32,.42,red).box(1.82,.5,0,.32,1.3,.42,red).box(1.55,1.5,0,.72,.32,.42,red);
      for(const [x,z] of [[-.4,.3],[.35,.42],[.1,-.42]])b.box(x,2.34,z,.46,.36,.46,white,true);
      for(const [x,z] of [[-.45,-.2],[.4,-.1]])b.bar([x,2.95,z],[x+.22,3.4,z],.16,.16,ice).bar([x+.22,3.4,z],[x-.06,3.9,z],.14,.14,ice).bar([x-.06,3.9,z],[x+.14,4.3,z],.1,.1,ice);
      return b.geometry().rotateY(-.5).rotateX(.42);
    case "tree": return conifer(0).rotateZ(.28);
    case "snowball": return snowball();
    case "points": return starShape().rotateY(.24);
  }
}

import type * as THREE from "three";
import type { Address } from "./address";
import type { Neighbor } from "./neighbors";

export type FixtureKind = "exit" | "fire" | "chair" | "table" | "fridge" | "range" | "host" | "wall" | "shelf";
export interface Point { x: number; z: number }
export interface Pose extends Point { yaw: number }

// Axis-aligned footprint, with the occupied face looking along (sin yaw, -cos yaw).
export interface Fixture extends Pose {
  kind: FixtureKind;
  w: number;
  d: number;
  height: number;
}
export interface FloorPlan {
  layout: string;
  width: number;
  depth: number;
  arrivals: [Pose, Pose];
  fixtures: Fixture[];
}
export interface Interior {
  scene: THREE.Scene;
  update(dt: number, fridge: boolean, cooking: boolean): void;
  dispose(): void;
}
export type PlanRoom = (building: Address) => FloorPlan;
export type Furnish = (building: Address, plan: FloorPlan, host: Neighbor) => Interior;

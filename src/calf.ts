import { Build } from "./build";
const FUR = 0xa5673a, DARK = 0x6d4024, MUZZLE = 0xc99a6c, RED = 0xc4161f, BLACK = 0x15181d;
/** A baby moose with a red scarf, facing -z. It stands 2.8 tall on long legs, or lies down with its legs tucked in to ride on the back of a sled. */
export function calf(lying = false) {
  const b = new Build(), y = lying ? 0.35 : 1.25; b.box(0, y, 0.1, 0.86, 0.8, 1.5, FUR, true).box(0, y + 0.8, -0.4, 0.7, 0.22, 0.6, DARK, true).box(0, y + 0.5, -0.8, 0.5, 0.75, 0.5, FUR).box(0, y + 0.52, -0.82, 0.66, 0.26, 0.62, RED).box(0.24, y + 0.06, -1.1, 0.2, 0.5, 0.1, RED);
  b.box(0, y + 0.95, -1.05, 0.62, 0.62, 0.8, FUR).box(0, y + 0.86, -1.6, 0.6, 0.5, 0.46, MUZZLE).box(0, y + 0.3, 0.9, 0.2, 0.3, 0.12, DARK); for (const s of [-1, 1]) {
    b.box(s * 0.46, y + 1.36, -0.82, 0.44, 0.2, 0.2, DARK).box(s * 0.32, y + 1.24, -1.24, 0.06, 0.18, 0.18, BLACK).box(s * 0.15, y + 1.18, -1.84, 0.1, 0.1, 0.04, BLACK);
    for (const z of [-0.5, 0.68]) if (lying) b.box(s * 0.48, 0.1, z - 0.18, 0.24, 0.3, 0.8, FUR).box(s * 0.48, 0.1, z - 0.62, 0.26, 0.26, 0.2, BLACK); else b.box(s * 0.28, 0.2, z, 0.24, 1.1, 0.28, FUR).box(s * 0.28, 0, z - 0.03, 0.3, 0.24, 0.36, BLACK); }
  return b.geometry();
}

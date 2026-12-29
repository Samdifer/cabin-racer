import type { Land } from "./world";

const WIDTH = new Map([["path", 2.9], ["winter", 4.4], ["forest", 4.4]]);

export function packTrails(grid: Pick<Land, "x0" | "z0" | "cols" | "rows" | "cell">, kind: Uint8Array,
                           trails: readonly { kind: string; line: readonly (readonly number[])[] }[], snow: number, road: number): void {
  const { x0, z0, cols, rows, cell } = grid, box = cell / 2 + 1e-6;
  for (const { kind: type, line } of trails) {
    const width = WIDTH.get(type); if (!width) continue;
    const half = width / 2, reach = Math.max(half, box);
    for (let k = 1; k < line.length; k++) {
      const ax = line[k - 1][0], az = -line[k - 1][1], dx = line[k][0] - ax, dz = -line[k][1] - az, length2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((ax + Math.min(0, dx) - reach - x0) / cell)), i1 = Math.min(cols - 1, Math.floor((ax + Math.max(0, dx) + reach - x0) / cell));
      const j0 = Math.max(0, Math.floor((az + Math.min(0, dz) - reach - z0) / cell)), j1 = Math.min(rows - 1, Math.floor((az + Math.max(0, dz) + reach - z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const o = j * cols + i; if (kind[o] !== snow) continue;
        const px = x0 + (i + 0.5) * cell - ax, pz = z0 + (j + 0.5) * cell - az, at = Math.min(1, Math.max(0, (px * dx + pz * dz) / length2));
        const near = (px - at * dx) ** 2 + (pz - at * dz) ** 2 <= half * half;
        const crossesCell = Math.abs(px - dx / 2) <= Math.abs(dx) / 2 + box && Math.abs(pz - dz / 2) <= Math.abs(dz) / 2 + box
          && Math.abs(px * dz - pz * dx) <= box * (Math.abs(dx) + Math.abs(dz));
        if (near || crossesCell) kind[o] = road;
      }
    }
  }
}

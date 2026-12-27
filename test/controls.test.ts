import { expect, test } from "bun:test";
import { type Device, schemes } from "../src/input";
const mac: Device = { pads: 0, coarse: false, touch: false }, phone: Device = { pads: 0, coarse: true, touch: true }, pads = (d: Device, n: number): Device => ({ ...d, pads: n });
test("without a pick the controls follow the device", () => { expect(schemes(1, [null, null], mac)).toEqual(["keys"]); expect(schemes(1, [null, null], pads(mac, 1))).toEqual(["pad"]); expect(schemes(1, [null, null], phone)).toEqual(["touch"]); expect(schemes(1, [null, null], pads(phone, 1))).toEqual(["pad"]); });
test("a pick wins when the device has it, and falls back to something that works when not", () => {
  expect(schemes(1, ["keys", null], pads(mac, 1))).toEqual(["keys"]); expect(schemes(1, ["touch", null], pads(phone, 1))).toEqual(["touch"]); expect(schemes(1, ["pad", null], mac)).toEqual(["keys"]); expect(schemes(1, ["pad", null], phone)).toEqual(["touch"]); expect(schemes(1, ["touch", null], mac)).toEqual(["keys"]); expect(schemes(1, ["touch", null], pads(mac, 1))).toEqual(["keys"]);
});
test("two players share out the controllers", () => {
  expect(schemes(2, [null, null], pads(mac, 1))).toEqual(["keys", "pad"]); expect(schemes(2, ["pad", null], pads(mac, 1))).toEqual(["pad", "keys"]); expect(schemes(2, ["pad", "pad"], pads(mac, 1))).toEqual(["pad", "keys"]); expect(schemes(2, [null, null], pads(mac, 2))).toEqual(["pad", "pad"]); expect(schemes(2, ["keys", "keys"], pads(mac, 2))).toEqual(["keys", "keys"]); expect(schemes(2, ["touch", null], mac)).toEqual(["keys", "keys"]);
});

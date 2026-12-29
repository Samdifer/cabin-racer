import { describe, expect, test } from "bun:test";
import { neighbor, type Neighbor, type Role } from "../src/neighbors";

const ALL_ROLES: readonly Role[] = [
  "ranger",
  "butcher",
  "mechanic",
  "cook",
  "clerk",
  "marina",
  "lookout",
  "angler",
  "stable",
  "neighbor",
  "rider",
  "visitor",
];

const REGULAR_ROLES: readonly Role[] = [
  "ranger",
  "butcher",
  "mechanic",
  "cook",
  "clerk",
  "marina",
  "lookout",
  "angler",
  "stable",
];

const PROCEDURAL_ROLES: readonly Role[] = ["neighbor", "rider", "visitor"];

function sampleEncounters(): Neighbor[] {
  const out: Neighbor[] = [];
  for (const role of ALL_ROLES) {
    const sites = PROCEDURAL_ROLES.includes(role) ? 45 : 6;
    const visits = PROCEDURAL_ROLES.includes(role) ? 6 : 5;
    for (let site = 0; site < sites; site++) {
      for (let visit = 0; visit < visits; visit++) {
        out.push(neighbor(role, site, visit));
      }
    }
  }
  return out;
}

describe("neighbor API contract and determinism", () => {
  test("same role, site, and visit always returns an identical character", () => {
    for (const role of ALL_ROLES) {
      for (const site of [-7, 0, 1, 14, 999]) {
        for (const visit of [0, 1, 2, 5]) {
          const first = neighbor(role, site, visit);
          const second = neighbor(role, site, visit);
          expect(second).toEqual(first);
          expect(second).not.toBe(first);
          expect(second.talk).not.toBe(first.talk);
        }
      }
    }
  });

  test("mutating a returned neighbor does not corrupt subsequent calls", () => {
    const a = neighbor("ranger", 0, 0);
    a.name = "Changed";
    a.talk[0].ask = "Mutated?";
    a.talk.push({ ask: "Extra?", answer: "Nope." });
    const b = neighbor("ranger", 0, 0);
    expect(b.name).not.toBe("Changed");
    expect(b.talk[0].ask).not.toBe("Mutated?");
    expect(b.talk.length).toBe(3);
  });

  test("handles edge-case site and visit numbers cleanly", () => {
    for (const role of ALL_ROLES) {
      for (const [site, visit] of [
        [-100, -3],
        [0, 0],
        [1.9, 2.7],
        [Number.NaN, Number.NaN],
        [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
      ] as const) {
        const n = neighbor(role, site, visit);
        expect(n.id.length).toBeGreaterThan(0);
        expect(n.name.length).toBeGreaterThan(0);
        expect(n.job.length).toBeGreaterThan(0);
        expect(Number.isInteger(n.color)).toBe(true);
        expect(n.color).toBeGreaterThanOrEqual(0);
        expect(n.color).toBeLessThanOrEqual(0xffffff);
        expect(n.hello.length).toBeGreaterThan(0);
        expect(n.talk.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("recurring named regulars", () => {
  test("every regular role keeps a stable identity across sites and visits, with distinct names per role", () => {
    const regularIds = new Set<string>();
    const regularNames = new Set<string>();

    for (const role of REGULAR_ROLES) {
      const base = neighbor(role, 0, 0);
      regularIds.add(base.id);
      regularNames.add(base.name);

      for (const site of [0, 1, 5, 22]) {
        for (const visit of [0, 1, 2, 3, 4]) {
          const seen = neighbor(role, site, visit);
          expect(seen.id).toBe(base.id);
          expect(seen.name).toBe(base.name);
          expect(seen.job).toBe(base.job);
          expect(seen.color).toBe(base.color);
        }
      }
    }

    expect(regularIds.size).toBe(REGULAR_ROLES.length);
    expect(regularNames.size).toBe(REGULAR_ROLES.length);
  });

  test("named regulars vary greetings and dialogue across return visits", () => {
    for (const role of REGULAR_ROLES) {
      const visits = [0, 1, 2, 3].map(v => neighbor(role, 0, v));
      const hellos = new Set(visits.map(v => v.hello));
      const talkSets = new Set(visits.map(v => v.talk.map(t => t.ask).join("|")));
      expect(hellos.size).toBeGreaterThanOrEqual(3);
      expect(talkSets.size).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("procedural neighbors, riders, and visitors", () => {
  test("recombine names, jobs, colors, greetings, and dialogue across sites", () => {
    for (const role of PROCEDURAL_ROLES) {
      const cast = Array.from({ length: 30 }, (_, site) => neighbor(role, site, 0));
      expect(new Set(cast.map(c => c.id)).size).toBeGreaterThanOrEqual(25);
      expect(new Set(cast.map(c => c.name)).size).toBeGreaterThanOrEqual(20);
      expect(new Set(cast.map(c => c.job)).size).toBeGreaterThanOrEqual(6);
      expect(new Set(cast.map(c => c.color)).size).toBeGreaterThanOrEqual(5);
      expect(new Set(cast.map(c => c.hello)).size).toBeGreaterThanOrEqual(6);
      expect(new Set(cast.map(c => c.talk.map(t => t.ask).join("|"))).size).toBeGreaterThanOrEqual(15);
    }
  });

  test("same procedural site keeps the same person across visits while rotating lines", () => {
    for (const role of PROCEDURAL_ROLES) {
      for (const site of [0, 4, 11]) {
        const v0 = neighbor(role, site, 0);
        const v1 = neighbor(role, site, 1);
        const v2 = neighbor(role, site, 2);
        expect(v1.id).toBe(v0.id);
        expect(v1.name).toBe(v0.name);
        expect(v1.job).toBe(v0.job);
        expect(v1.color).toBe(v0.color);
        expect(v2.id).toBe(v0.id);
        expect(new Set([v0.hello, v1.hello, v2.hello]).size).toBeGreaterThanOrEqual(2);
        expect(v0.talk.map(t => t.ask)).not.toEqual(v1.talk.map(t => t.ask));
      }
    }
  });

  test("procedural names do not collide with named regulars or existing game NPCs", () => {
    const regularNames = new Set(REGULAR_ROLES.map(r => neighbor(r, 0, 0).name));
    const existingNpcs = new Set([
      "Bob Kois",
      "Dody Kois",
      "Eric Young",
      "Tom Collins",
      "Loretta",
      "Santa",
      "Kitty",
    ]);

    for (const role of PROCEDURAL_ROLES) {
      for (let site = 0; site < 80; site++) {
        const { name } = neighbor(role, site, 0);
        expect(regularNames.has(name)).toBe(false);
        expect(existingNpcs.has(name)).toBe(false);
      }
    }
  });
});

describe("text length, formatting, and content rules", () => {
  test("every sampled encounter respects length, uniqueness, and clean text constraints", () => {
    const encounters = sampleEncounters();
    const forbiddenPunct = /[;:—–]/;
    const forbiddenMarkup = /[<>*_`#[\]{}~]/;
    const forbiddenVoiceCues = /\((?:laughs|sighs|chuckles|whispers|waves|grins)\)|\.mp3\b/i;
    const forbiddenRealism = /\$\d|\b(?:miles?|meters?|km|minutes?)\b|\b\d+\s*(?:pts|points|mi|feet|ft|yards?)\b|\b(?:CR|FR)\s*\d|\bCounty Road\b|\bForest Road\b|\bHighway\b|\bcaliber\b|\bstatute\b/i;

    for (const n of encounters) {
      expect(n.hello.length).toBeGreaterThan(10);
      expect(n.hello.length).toBeLessThan(108);
      expect(n.hello).not.toMatch(forbiddenPunct);
      expect(n.hello).not.toMatch(forbiddenMarkup);
      expect(n.hello).not.toMatch(forbiddenVoiceCues);
      expect(n.hello).not.toMatch(forbiddenRealism);
      expect(n.name).not.toMatch(forbiddenPunct);
      expect(n.job).not.toMatch(forbiddenPunct);

      expect(n.talk.length).toBeGreaterThanOrEqual(3);
      const asks = new Set<string>();
      for (const { ask, answer } of n.talk) {
        expect(ask.length).toBeGreaterThan(4);
        expect(ask.length).toBeLessThan(34);
        expect(answer.length).toBeGreaterThan(12);
        expect(answer.length).toBeLessThan(108);
        expect(ask).not.toMatch(forbiddenPunct);
        expect(ask).not.toMatch(forbiddenMarkup);
        expect(answer).not.toMatch(forbiddenPunct);
        expect(answer).not.toMatch(forbiddenMarkup);
        expect(answer).not.toMatch(forbiddenVoiceCues);
        expect(answer).not.toMatch(forbiddenRealism);
        expect(asks.has(ask)).toBe(false);
        asks.add(ask);
      }
    }
  });

  test("local Cabin Racer facts and cast cross-references appear accurately", () => {
    const allText = sampleEncounters()
      .flatMap(n => [n.hello, ...n.talk.flatMap(t => [t.ask, t.answer])])
      .join("\n");

    expect(allText).toMatch(/Visitor Center/i);
    expect(allText).toMatch(/one (?:species )?tag at a time/i);
    expect(allText).toMatch(/elk/i);
    expect(allText).toMatch(/black bear/i);
    expect(allText).toMatch(/pronghorn/i);
    expect(allText).toMatch(/marked (?:game )?grounds/i);
    expect(allText).toMatch(/packed rifle/i);
    expect(allText).toMatch(/upstairs at Bob's/i);
    expect(allText).toMatch(/on foot/i);
    expect(allText).toMatch(/no moose|never moose|moose stay off limits/i);
    expect(allText).toMatch(/field-dressed/i);
    expect(allText).toMatch(/Hahns Peak Village/i);
    expect(allText).toMatch(/range/i);
    expect(allText).toMatch(/fire/i);
    expect(allText).toMatch(/Yeti/i);
    expect(allText).toMatch(/Bigfoot/i);
    expect(allText).toMatch(/binoculars/i);
    expect(allText).toMatch(/sled weapon case/i);
    expect(allText).toMatch(/Steamboat Lake/i);

    const regularFirstNames = REGULAR_ROLES.map(r => neighbor(r, 0, 0).name.split(" ")[0]);
    const crossMentions = regularFirstNames.filter(first =>
      REGULAR_ROLES.some(role => {
        const other = neighbor(role, 0, 0);
        if (other.name.startsWith(first)) return false;
        const lines = [0, 1, 2, 3].flatMap(v => {
          const n = neighbor(role, 0, v);
          return [n.hello, ...n.talk.map(t => t.answer)];
        });
        return lines.some(line => new RegExp(`\\b${first}\\b`).test(line));
      }),
    );
    expect(crossMentions.length).toBeGreaterThanOrEqual(7);
  });
});

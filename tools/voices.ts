/** Raw takes to game recordings: `bun tools/voices.ts <folder with recorded.json and takes-raw/>`. Trims the silence, brings everybody to one level and writes assets/voices/<line>.mp3, with who spoke it in assets/voices/cast.json. */
import { mkdirSync } from "node:fs";
const from = process.argv[2], out = import.meta.dir + "/../assets/voices"; if (!from) throw new Error("which folder?"); mkdirSync(out, { recursive: true });
const made: Record<string, { say: string; voice: string; generation: string }> = await Bun.file(`${from}/recorded.json`).json(), jobs = Object.keys(made), LEVEL = -19, PEAK = 0.84;
const ffmpeg = async (...a: string[]) => { const p = Bun.spawn(["ffmpeg", "-hide_banner", "-nostats", "-y", ...a], { stderr: "pipe", stdout: "ignore" }), said = await new Response(p.stderr).text(); if (await p.exited) throw new Error(said.slice(-400)); return said; };
/** Silence off both ends, a breath left on each. */
const cut = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03", trim = `${cut},areverse,${cut},areverse`; let odd = 0;
await Promise.all(Array.from({ length: 6 }, async () => { for (let id = jobs.shift(); id; id = jobs.shift()) {
  const raw = `${from}/takes-raw/${id}.mp3`, mean = Number(/mean_volume: (-?[\d.]+)/.exec(await ffmpeg("-i", raw, "-af", `${trim},volumedetect`, "-f", "null", "-"))?.[1]); if (!(mean > -45)) { console.log("nearly silent", id, mean); odd++; continue; }
  await ffmpeg("-i", raw, "-af", `${trim},volume=${LEVEL - mean}dB,alimiter=limit=${PEAK}:level=false`, "-ac", "1", "-ar", "24000", "-b:a", "40k", "-map_metadata", "-1", `${out}/${id}.mp3`);
} }));
await Bun.write(`${out}/cast.json`, JSON.stringify(Object.fromEntries(Object.entries(made).sort().map(([id, m]) => [id, { say: m.say, voice: m.voice, generation: m.generation }])), null, 1)); console.log(Object.keys(made).length - odd, "voices");

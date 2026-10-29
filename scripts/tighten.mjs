#!/usr/bin/env node
// Tighten a reel: cut out pauses between words (jump cuts) and alternate a punch-in zoom on every cut,
// like the reference edit. Rewrites only "segments" in reel.json — captions/scenes/sfx are in source
// time, so they stay valid.
//
//   node scripts/tighten.mjs reels/<slug> [--gap 0.45] [--pad 0.12] [--punch 1.12] [--from 0] [--to 999]
//
//   --gap    pauses longer than this (seconds) are removed            (default 0.45)
//   --noise  silence threshold in dB (default: mean loudness − 18 dB)
//   --pad    breathing room kept before/after each word                (default 0.12)
//   --min-cut  a pause is only removed if at least this much goes      (default 0.45)
//   --min-shot no shot (segment) shorter than this — tiny shots with a zoom change read as glitches (default 2.0)
//   --punch  zoom used on every other segment; 1 disables punch-ins    (default 1.12; 1 for the scientific
//            channel, whose frame is burned into the source — theme.json channels.<channel>.punch)
//   --from/--to  only keep source between these times (trim head/tail)
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ROOT, args, parseTime, probe } from "./lib/env.mjs";
import { stringify } from "./lib/json.mjs";

const a = args(process.argv.slice(2));
const dir = a._[0];
if (!dir) {
  console.error("usage: node scripts/tighten.mjs reels/<slug> [--gap 0.45] [--pad 0.12] [--punch 1.12]");
  process.exit(1);
}
const gap = Number(a.gap ?? 0.45);
const pad = Number(a.pad ?? 0.12);
const minCut = Number(a["min-cut"] ?? 0.45);
const minShot = Number(a["min-shot"] ?? 2.0);
const specPath = path.join(dir, "reel.json");
const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
const channels = JSON.parse(fs.readFileSync(path.join(ROOT, "lib/theme.json"), "utf8")).channels;
const punch = Number(a.punch ?? channels[spec.channel || "general"]?.punch ?? 1.12);
const src = path.join(dir, spec.source || "media/source.mp4");
const from = parseTime(a.from) ?? 0;
const to = parseTime(a.to) ?? probe(src).duration;

// Whisper stretches word timings across pauses, so pauses are found in the audio itself:
// silence = quieter than (mean loudness − 18 dB) for longer than --gap. A pause is only cut when no
// transcribed word STARTS inside it (quiet words like «إذا كان» otherwise get swallowed).
const meanOut = spawnSync("ffmpeg", ["-hide_banner", "-i", src, "-af", "volumedetect", "-vn", "-f", "null", "-"], { encoding: "utf8" }).stderr;
const mean = Number((meanOut.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1] ?? -20);
const noise = Number(a.noise ?? (mean - 18).toFixed(1));
const sdOut = spawnSync("ffmpeg", ["-hide_banner", "-i", src, "-af", `silencedetect=noise=${noise}dB:d=${gap}`, "-vn", "-f", "null", "-"], { encoding: "utf8" }).stderr;
const silences = [];
for (const m of sdOut.matchAll(/silence_start:\s*(-?[\d.]+)[\s\S]*?silence_end:\s*([\d.]+)/g)) silences.push([Math.max(0, Number(m[1])), Number(m[2])]);

const trPath = path.join(dir, "transcript.json");
const wordStarts = fs.existsSync(trPath) ? JSON.parse(fs.readFileSync(trPath, "utf8")).map((w) => w.start) : [];

const r3 = (n) => Math.round(n * 1000) / 1000;
const segs = [];
let protectedPauses = 0;
let cursor = from;
for (const [s0, s1] of silences) {
  const cutIn = s0 + pad;
  const cutOut = s1 - pad;
  if (cutOut - cutIn < minCut || cutOut <= from || cutIn >= to) continue; // tiny cuts = visible jumps for nothing
  if (wordStarts.some((t) => t > cutIn + 0.05 && t < cutOut - 0.05)) {
    protectedPauses++;
    continue;
  }
  if (cutIn > cursor) segs.push({ in: cursor, out: Math.min(cutIn, to) });
  cursor = Math.max(cursor, cutOut);
}
if (cursor < to) segs.push({ in: cursor, out: to });
if (!segs.length) throw new Error("everything is silent?");
// No shot shorter than --min-shot: drop the cut on whichever side gives the shorter merge (the pause stays in).
const merged = segs.filter((s) => s.out - s.in >= 0.3).map((s) => ({ ...s }));
for (let changed = true; changed && merged.length > 1; ) {
  changed = false;
  for (let i = 0; i < merged.length; i++) {
    if (merged[i].out - merged[i].in >= minShot) continue;
    const j = i === 0 ? 1 : i === merged.length - 1 ? i - 1 : merged[i - 1].out - merged[i - 1].in <= merged[i + 1].out - merged[i + 1].in ? i - 1 : i + 1;
    const [a0, b0] = j < i ? [j, i] : [i, j];
    merged.splice(a0, 2, { in: merged[a0].in, out: merged[b0].out });
    changed = true;
    break;
  }
}
const base = spec.framing?.zoom ?? 1;
spec.segments = merged.map((s, i) => {
  const seg = { in: r3(Math.max(0, s.in)), out: r3(Math.min(to, s.out)) };
  if (punch !== 1 && i % 2 === 1) seg.zoom = r3(base * punch);
  return seg;
});
fs.writeFileSync(specPath, stringify(spec) + "\n");
const kept = spec.segments.reduce((n, s) => n + s.out - s.in, 0);
console.log(`silence threshold ${noise} dB, ${silences.length} pause(s) found, ${protectedPauses} kept because a word starts inside`);
console.log(`${spec.segments.length} segment(s), ${kept.toFixed(1)}s kept of ${(to - from).toFixed(1)}s. Rebuild: node scripts/build.mjs ${dir}`);

#!/usr/bin/env node
// Create a new reel project from a video (an already-trimmed reel, or a range of a long video).
//
//   node scripts/new-reel.mjs <video> --slug <slug> [--channel general|scientific] [--series "عشر ذي الحجة"] [--title "..."]
//                             [--in 12:30 --out 13:42]          # cut a range out of a long video
//                             [--transcript sources/<name>/transcript.json]  # reuse a long-video transcript
//                             [--model large-v3] [--no-transcribe] [--force]
//
// Produces reels/<slug>/ : media/source.mp4 (H.264, 30fps, loudness-normalised), transcript.json,
// a first-draft reel.json (auto-chunked 3–4 word captions, no scenes yet), index.html, images/.
// The channel is detected from the video (the scientific layout has the «الشيخ / أمجد سمير» pill burned in);
// --channel overrides it. --series is the label at the top (only when the user gives one).
// The final render is named after the video file ("outputName"; "<name> - 2" for a second reel cut from it).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, HF, hf, run, parseTime, probe, args, slugify } from "./lib/env.mjs";
import { autoChunk } from "./lib/captions.mjs";
import { stringify } from "./lib/json.mjs";
import { build } from "./build.mjs";

const a = args(process.argv.slice(2));
const video = a._[0];
if (!video || !fs.existsSync(video)) {
  console.error("usage: node scripts/new-reel.mjs <video> --slug <slug> [--channel general|scientific] [--series ...] [--in t --out t] [--transcript file]");
  process.exit(1);
}
const tIn = parseTime(a.in) ?? 0;
const tOut = parseTime(a.out);
const channels = JSON.parse(fs.readFileSync(path.join(ROOT, "lib/theme.json"), "utf8")).channels;
const channel = a.channel || detectChannel(video, tIn, tOut ?? probe(video).duration);
if (!channels[channel]) {
  console.error(`--channel must be "general" (القناة العامة) or "scientific" (القناة العلمية), got "${channel}"`);
  process.exit(1);
}
const slug = slugify(a.slug || `${path.basename(video, path.extname(video))}${a.in ? "-" + Math.round(tIn) : ""}`);
const reelDir = path.join(ROOT, "reels", slug);
if (fs.existsSync(path.join(reelDir, "reel.json")) && !a.force) {
  console.error(`reels/${slug} already exists (pass --force to overwrite its media and draft).`);
  process.exit(1);
}
for (const d of ["media", "images", "renders"]) fs.mkdirSync(path.join(reelDir, d), { recursive: true });

// 1. source: cut + normalise. 30fps CFR H.264 with short GOP (fast seeking), loudness -14 LUFS for social.
const srcOut = path.join(reelDir, "media/source.mp4");
console.log(`→ preparing media/source.mp4 ${tOut ? `(${tIn}s → ${tOut}s)` : ""}`);
const info = probe(video);
run("ffmpeg", [
  "-v", "error", "-stats", "-y",
  ...(tIn ? ["-ss", String(tIn)] : []),
  "-i", video,
  ...(tOut ? ["-t", String(tOut - tIn)] : []),
  "-vf", "fps=30,scale=-2:'min(ih,2160)'",
  "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-g", "30", "-pix_fmt", "yuv420p",
  ...(info.hasAudio ? ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k"] : ["-an"]),
  "-movflags", "+faststart",
  srcOut,
]);
const src = probe(srcOut);

// 2. transcript (word-level, Arabic). Reuse a long-video transcript when given, else run Whisper large-v3.
let words = [];
const trPath = path.join(reelDir, "transcript.json");
if (a.transcript) {
  const all = JSON.parse(fs.readFileSync(a.transcript, "utf8"));
  const end = tOut ?? Infinity;
  words = all
    .filter((w) => w.start >= tIn - 0.05 && w.end <= end + 0.05)
    .map((w, i) => ({ id: `w${i}`, text: w.text, start: +(w.start - tIn).toFixed(3), end: +(w.end - tIn).toFixed(3) }));
  fs.writeFileSync(trPath, JSON.stringify(words, null, 2));
  console.log(`→ sliced ${words.length} words from ${a.transcript}`);
} else if (a.transcribe !== false) {
  console.log(`→ transcribing (whisper ${a.model || "large-v3"}, Arabic)…`);
  hf(["transcribe", srcOut, "--engine", "whisper", "--model", a.model || "large-v3", "--language", "ar", "--dir", reelDir]);
  words = JSON.parse(fs.readFileSync(trPath, "utf8"));
}

// 3. HyperFrames project files (each reel is its own HyperFrames project)
const pkg = {
  name: slug,
  private: true,
  type: "module",
  scripts: {
    dev: `npx --yes ${HF} preview`,
    check: `npx --yes ${HF} check`,
    render: "node ../../scripts/render.mjs .",
  },
};
fs.writeFileSync(path.join(reelDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
fs.writeFileSync(
  path.join(reelDir, "hyperframes.json"),
  JSON.stringify(
    {
      $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
      registry: "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
      paths: { blocks: "compositions", components: "compositions/components", assets: "assets" },
      media: { autoProxy: true },
    },
    null,
    2,
  ) + "\n",
);
fs.writeFileSync(path.join(reelDir, "meta.json"), JSON.stringify({ id: slug, name: a.title || slug, createdAt: new Date().toISOString() }, null, 2) + "\n");
fs.writeFileSync(
  path.join(reelDir, "CLAUDE.md"),
  `# Reel: ${slug}\n\nThis reel is part of the amjad-reels toolkit. Read ../../CLAUDE.md first.\n\n- Edit **reel.json** (source of truth), then rebuild: \`node ../../scripts/build.mjs .\`\n- Never hand-edit index.html — it is regenerated.\n- Image prompts for the user: IMAGE_PROMPTS.md · images go in images/\n`,
);

// 4. first-draft reel.json
const reel = {
  slug,
  title: a.title || "",
  series: a.series ?? "",
  channel,
  outputName: outputName(video),
  source: "media/source.mp4",
  origin: { file: path.resolve(video), in: tIn, out: tOut ?? info.duration },
  sourceInfo: { width: src.width, height: src.height, duration: +src.duration.toFixed(3) },
  // the scientific channel's source has the framed card on its right: start from the channel's crop
  framing: { x: 0.5, y: 0.5, zoom: 1, ...channels[channel].framing },
  segments: [{ in: 0, out: +src.duration.toFixed(3) }],
  captions: autoChunk(words),
  scenes: [],
  sfx: [],
  theme: {},
};
fs.writeFileSync(path.join(reelDir, "reel.json"), stringify(reel) + "\n");
console.log(`→ draft reel.json: ${reel.captions.length} captions`);

build(reelDir);
console.log(`\nDone: reels/${slug}/  (source ${src.width}x${src.height}, ${src.duration.toFixed(1)}s)`);

// the final render is named after the original video file; a second reel cut from the same file gets " - 2", …
function outputName(video) {
  const base = path.parse(video).name;
  const src = path.resolve(video);
  let n = 1;
  for (const d of fs.readdirSync(path.join(ROOT, "reels"))) {
    if (d === slug) continue;
    const f = path.join(ROOT, "reels", d, "reel.json");
    if (fs.existsSync(f) && JSON.parse(fs.readFileSync(f, "utf8")).origin?.file === src) n++;
  }
  return n === 1 ? base : `${base.trimEnd()} - ${n}`;
}

// scientific videos carry the «الشيخ / أمجد سمير» pill at a fixed spot: compare that spot with the saved template
// (SSIM ≈ 0.99 on scientific videos, ≈ 0.1 on general ones) at three moments of the clip
function detectChannel(video, from, to) {
  const { template, crop, minSsim } = channels.scientific.detect;
  const [w, h, x, y] = crop;
  const scores = [0.15, 0.5, 0.85].map((f) => {
    const r = spawnSync("ffmpeg", [
      "-hide_banner", "-ss", String(from + f * (to - from)), "-i", video, "-i", path.join(ROOT, template), "-frames:v", "1",
      "-filter_complex", `[0:v]scale=1920:1080,crop=${w}:${h}:${x}:${y},format=gray[a];[1:v]format=gray[b];[a][b]ssim`, "-f", "null", "-",
    ], { encoding: "utf8" });
    return Number((r.stderr.match(/All:([\d.]+)/) || [])[1] ?? 0);
  });
  const score = scores.sort((p, q) => p - q)[1];
  const channel = score >= minSsim ? "scientific" : "general";
  console.log(`→ channel: ${channel} (${channel === "scientific" ? "القناة العلمية" : "القناة العامة"}), detected — name-pill match ${score.toFixed(2)}`);
  return channel;
}

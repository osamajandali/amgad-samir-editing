#!/usr/bin/env node
// Create a new reel project from a video (an already-trimmed reel, or a range of a long video).
//
//   node scripts/new-reel.mjs <video> --slug <slug> --channel general|scientific --series "عشر ذي الحجة" [--title "..."]
//                             [--in 12:30 --out 13:42]          # cut a range out of a long video
//                             [--transcript sources/<name>/transcript.json]  # reuse a long-video transcript
//                             [--model large-v3] [--no-transcribe] [--force]
//
// Produces reels/<slug>/ : media/source.mp4 (H.264, 30fps, loudness-normalised), transcript.json,
// a first-draft reel.json (auto-chunked 3–4 word captions, no scenes yet), index.html, images/.
// --channel and --series (the title shown at the top of the video; "" hides it) are required: ask the user.
// The final render is named after the video file ("outputName"; "<name> - 2" for a second reel cut from it).
import fs from "node:fs";
import path from "node:path";
import { ROOT, HF, hf, run, parseTime, probe, args, slugify } from "./lib/env.mjs";
import { autoChunk } from "./lib/captions.mjs";
import { stringify } from "./lib/json.mjs";
import { build } from "./build.mjs";

const a = args(process.argv.slice(2));
const video = a._[0];
if (!video || !fs.existsSync(video)) {
  console.error('usage: node scripts/new-reel.mjs <video> --slug <slug> --channel general|scientific --series "<title>" [--in t --out t] [--transcript file]');
  process.exit(1);
}
if (a.series === undefined || a.series === true) {
  console.error('--series is required: the video title shown at the top (ask the user; --series "" hides it)');
  process.exit(1);
}
const channel = a.channel;
if (!["general", "scientific"].includes(channel)) {
  console.error(`--channel is required (ask the user): "general" (القناة العامة) or "scientific" (القناة العلمية)${channel ? `, got "${channel}"` : ""}`);
  process.exit(1);
}
const tIn = parseTime(a.in) ?? 0;
const tOut = parseTime(a.out);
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
  title: a.title || a.series,
  series: a.series,
  channel,
  outputName: outputName(video),
  source: "media/source.mp4",
  origin: { file: path.resolve(video), in: tIn, out: tOut ?? info.duration },
  sourceInfo: { width: src.width, height: src.height, duration: +src.duration.toFixed(3) },
  framing: { x: 0.5, y: 0.5, zoom: 1 },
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

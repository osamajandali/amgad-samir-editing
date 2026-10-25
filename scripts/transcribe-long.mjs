#!/usr/bin/env node
// Transcribe a full lecture/video once, so Claude can read it and pick reel-worthy moments.
//
//   node scripts/transcribe-long.mjs <video> [--name <name>] [--model large-v3|medium]
//
// Writes sources/<name>/ :
//   source.json      path + duration of the original (the video itself is NOT copied)
//   transcript.json  word-level timestamps (Whisper, Arabic)
//   transcript.txt   readable lines "[mm:ss.s → mm:ss.s] text", split on pauses — read this to find reels
import fs from "node:fs";
import path from "node:path";
import { ROOT, hf, run, probe, args, slugify, fmtTime } from "./lib/env.mjs";

const a = args(process.argv.slice(2));
const video = a._[0];
if (!video || !fs.existsSync(video)) {
  console.error("usage: node scripts/transcribe-long.mjs <video> [--name name] [--model large-v3]");
  process.exit(1);
}
const name = slugify(a.name || path.basename(video, path.extname(video)));
const dir = path.join(ROOT, "sources", name);
fs.mkdirSync(dir, { recursive: true });
const info = probe(video);
fs.writeFileSync(path.join(dir, "source.json"), JSON.stringify({ file: path.resolve(video), ...info }, null, 2) + "\n");

// mono 16k wav is all Whisper needs, and much lighter than decoding the video
const wav = path.join(dir, "audio.wav");
console.log(`→ extracting audio (${fmtTime(info.duration)})`);
run("ffmpeg", ["-v", "error", "-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", wav]);
console.log(`→ transcribing with whisper ${a.model || "large-v3"} (Arabic). Long lectures take a while…`);
hf(["transcribe", wav, "--engine", "whisper", "--model", a.model || "large-v3", "--language", "ar", "--dir", dir]);
fs.rmSync(wav, { force: true });

const words = JSON.parse(fs.readFileSync(path.join(dir, "transcript.json"), "utf8"));
// readable lines: break on a pause > 0.7s, sentence punctuation, or ~18 words
const lines = [];
let cur = [];
const flush = () => {
  if (!cur.length) return;
  lines.push(`[${fmtTime(cur[0].start)} → ${fmtTime(cur[cur.length - 1].end)}] ${cur.map((w) => w.text).join(" ")}`);
  cur = [];
};
words.forEach((w, i) => {
  cur.push(w);
  const next = words[i + 1];
  if (!next || next.start - w.end > 0.7 || /[.؟?!]$/.test(w.text) || cur.length >= 18) flush();
});
flush();
fs.writeFileSync(path.join(dir, "transcript.txt"), lines.join("\n") + "\n");
console.log(`\nDone: sources/${name}/transcript.txt (${words.length} words, ${lines.length} lines)`);

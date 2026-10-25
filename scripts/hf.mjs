#!/usr/bin/env node
// Run the pinned HyperFrames CLI with a Node >= 22, from anywhere:
//   node scripts/hf.mjs check reels/<slug>
//   node scripts/hf.mjs preview reels/<slug> --background
//   node scripts/hf.mjs snapshot reels/<slug> --at 1,5.5,12
//   node scripts/hf.mjs render reels/<slug> --fps 30 --quality delivery --output reels/<slug>/renders/<slug>.mp4
import { hf } from "./lib/env.mjs";

try {
  const r = hf(process.argv.slice(2), { allowFail: true, cwd: process.cwd() });
  process.exit(r.status ?? 1);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

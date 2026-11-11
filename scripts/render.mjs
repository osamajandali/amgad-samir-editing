#!/usr/bin/env node
// Render a reel to reels/<slug>/renders/<name>.mp4, where <name> is the original video's file name
// (reel.json "outputName", written by new-reel.mjs; falls back to origin.file's name, then the slug).
//
//   node scripts/render.mjs reels/<slug>            # final: --quality delivery
//   node scripts/render.mjs reels/<slug> --draft    # quick check: --quality draft, "<name> (draft).mp4"
import fs from "node:fs";
import path from "node:path";
import { hf, args } from "./lib/env.mjs";

const a = args(process.argv.slice(2));
const dir = a._[0];
if (!dir || !fs.existsSync(path.join(dir, "reel.json"))) {
  console.error("usage: node scripts/render.mjs reels/<slug> [--draft]");
  process.exit(1);
}
const spec = JSON.parse(fs.readFileSync(path.join(dir, "reel.json"), "utf8"));
const name = outputName(spec);
const file = path.resolve(dir, "renders", `${name}${a.draft ? " (draft)" : ""}.mp4`);
fs.mkdirSync(path.dirname(file), { recursive: true });

console.log(`→ rendering ${path.relative(process.cwd(), file)}`);
hf(["render", path.resolve(dir), "--fps", "30", "--quality", a.draft ? "draft" : "delivery", "--output", file]);
console.log(`\nDone: ${file}`);

function outputName(spec) {
  const name = spec.outputName || (spec.origin?.file && path.parse(spec.origin.file).name) || spec.slug;
  return name.replace(/[/\\:*?"<>|]/g, "-");
}

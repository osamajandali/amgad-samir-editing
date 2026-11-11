// Shared environment helpers: the pinned HyperFrames CLI, a Node >= 22 to run it, time parsing.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const HF = "hyperframes@0.8.174"; // pinned so every reel renders identically; bump deliberately

// HyperFrames needs Node >= 22. If the current node is older, borrow a newer one from nvm.
export function hfEnv() {
  const env = { ...process.env };
  if (Number(process.versions.node.split(".")[0]) >= 22) return env;
  const nvm = path.join(os.homedir(), ".nvm/versions/node");
  if (fs.existsSync(nvm)) {
    const best = fs
      .readdirSync(nvm)
      .filter((v) => Number(v.replace(/^v/, "").split(".")[0]) >= 22)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
    if (best) {
      env.PATH = `${path.join(nvm, best, "bin")}${path.delimiter}${env.PATH}`;
      return env;
    }
  }
  throw new Error("HyperFrames needs Node.js 22 or newer. Install it (e.g. `nvm install 24`) and retry.");
}

// On Windows `npx` is a .cmd shim that spawnSync can't start without a shell (and a shell would
// mangle Arabic/space-containing args), so run npm's npx-cli.js with the node it ships with.
function npxCommand(env) {
  if (process.platform !== "win32") return ["npx", []];
  const dirs = (env.PATH || env.Path || "").split(path.delimiter);
  for (const dir of [path.dirname(process.execPath), ...dirs]) {
    const cli = path.join(dir, "node_modules/npm/bin/npx-cli.js");
    if (dir && fs.existsSync(cli) && fs.existsSync(path.join(dir, "node.exe"))) return [path.join(dir, "node.exe"), [cli]];
  }
  throw new Error("Could not find npx (npm). Install Node.js 22+ and retry.");
}

export function hf(args, opts = {}) {
  const env = hfEnv();
  const [cmd, pre] = npxCommand(env);
  const r = spawnSync(cmd, [...pre, "--yes", HF, ...args], { stdio: opts.capture ? "pipe" : "inherit", encoding: "utf8", env, cwd: opts.cwd || ROOT });
  if (r.error) throw new Error(`could not start hyperframes: ${r.error.message}`);
  if (r.status !== 0 && !opts.allowFail) throw new Error(`hyperframes ${args[0]} failed${r.stderr ? ": " + r.stderr.slice(-800) : ""}`);
  return r;
}

// Word-level Whisper transcript of `input` → <outDir>/transcript.json.
// The Windows whisper.cpp build can't open non-ASCII paths (e.g. an Arabic folder name), so there it reads and
// writes in an ASCII-named temp folder and the transcript is copied back.
export function transcribe(input, outDir, { model = "large-v3", language = "ar" } = {}) {
  const ascii = (p) => /^[\x20-\x7e]*$/.test(path.resolve(p));
  if (process.platform !== "win32" || (ascii(input) && ascii(outDir))) {
    return hf(["transcribe", input, "--engine", "whisper", "--model", model, "--language", language, "--dir", outDir]);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "amjad-whisper-"));
  if (!ascii(tmp)) throw new Error(`Whisper needs an English-letters temp folder on Windows, got ${tmp} — set TEMP to e.g. C:\\Temp`);
  try {
    const tmpIn = path.join(tmp, "input" + path.extname(input));
    fs.copyFileSync(input, tmpIn);
    const r = hf(["transcribe", tmpIn, "--engine", "whisper", "--model", model, "--language", language, "--dir", tmp]);
    fs.copyFileSync(path.join(tmp, "transcript.json"), path.join(outDir, "transcript.json"));
    return r;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: opts.capture ? "pipe" : "inherit", encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${cmd} failed${r.stderr ? ": " + r.stderr.slice(-800) : ""}`);
  return r;
}

// "75.5", "1:15.5", "01:01:15" → seconds
export function parseTime(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const parts = String(v).split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) throw new Error(`bad time "${v}"`);
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

export function fmtTime(t) {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${String(m).padStart(2, "0")}:${s}`;
}

export function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:format=duration", "-of", "json", file], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffprobe could not read ${file}`);
  const j = JSON.parse(r.stdout);
  const v = j.streams.find((s) => s.codec_type === "video");
  return { width: v?.width, height: v?.height, fps: v?.r_frame_rate, duration: Number(j.format.duration), hasAudio: j.streams.some((s) => s.codec_type === "audio") };
}

export function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      if (key.startsWith("no-")) out[key.slice(3)] = false;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) out[key] = argv[++i];
      else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

export function slugify(s) {
  return (
    String(s)
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 48) || "reel"
  );
}

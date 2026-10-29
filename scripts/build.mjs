#!/usr/bin/env node
// Build a reel: reels/<slug>/reel.json  ->  reels/<slug>/index.html (+ assets/, IMAGE_PROMPTS.md)
//
//   node scripts/build.mjs reels/<slug>
//
// reel.json is the single source of truth. All times in it are SOURCE seconds (seconds into
// media/source.mp4). This script maps them onto the edited timeline (after jump cuts), writes a
// static HyperFrames composition, and embeds the timing data that lib/runtime.js animates.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseCaption } from "./lib/captions.mjs";
import { writePrompts } from "./lib/prompts.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mov"];
const r3 = (n) => Math.round(n * 1000) / 1000;

export function build(reelDirArg, { quiet = false } = {}) {
  const reelDir = path.resolve(reelDirArg);
  const specPath = path.join(reelDir, "reel.json");
  if (!fs.existsSync(specPath)) throw new Error(`No reel.json in ${reelDir}`);
  const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, "lib/theme.json"), "utf8"));
  const channel = spec.channel || "general";
  if (!base.channels[channel]) throw new Error(`unknown channel "${channel}" (use ${Object.keys(base.channels).join(" or ")})`);
  const theme = deepMerge(deepMerge(base, base.channels[channel]), spec.theme || {});
  const warnings = [];
  if (!spec.channel) warnings.push(`reel.json has no "channel" — built as "general" (القناة العامة); set "scientific" for القناة العلمية`);
  const W = theme.width;
  const H = theme.height;
  TATWEEL = theme.tatweelRepeat || 1;

  copyAssets(reelDir);

  // ---------- source + segments (jump cuts) ----------
  const srcPath = path.join(reelDir, spec.source || "media/source.mp4");
  const src = probe(srcPath);
  const framing = { x: 0.5, y: 0.5, zoom: 1, ...(spec.framing || {}) };
  const segIn = spec.segments && spec.segments.length ? spec.segments : [{ in: 0, out: src.duration }];
  let cursor = 0;
  const segments = segIn.map((s, i) => {
    const out = Math.min(s.out, src.duration);
    if (!(out > s.in)) throw new Error(`segment ${i} has out <= in`);
    const seg = { ...framing, ...s, out, start: cursor, end: cursor + (out - s.in), i };
    cursor = seg.end;
    return seg;
  });
  const total = r3(cursor);
  // editing hygiene: tiny shots and zoom flip-flops read as glitches (team feedback)
  segments.forEach((s, i) => {
    const len = s.end - s.start;
    if (len < 1.5 && segments.length > 1) warnings.push(`segment ${i} (${s.in}-${s.out}) is only ${len.toFixed(2)}s — merge it (min ~2s per shot)`);
    const prev = segments[i - 1];
    if (prev && Math.abs(s.in - prev.out) < 0.4 && s.in > prev.out)
      warnings.push(`cut before segment ${i} removes only ${(s.in - prev.out).toFixed(2)}s — not worth a jump cut, merge it`);
  });

  // source time -> timeline time. bias: "in" snaps a cut-away time forward, "out" snaps it back.
  const map = (t, bias) => {
    for (const s of segments) if (t >= s.in - 1e-6 && t <= s.out + 1e-6) return r3(s.start + (Math.min(t, s.out) - s.in));
    if (bias === "in") {
      const next = segments.filter((s) => s.in > t).sort((a, b) => a.in - b.in)[0];
      return next ? r3(next.start) : null;
    }
    if (bias === "out") {
      const prev = segments.filter((s) => s.out < t).sort((a, b) => b.out - a.out)[0];
      return prev ? r3(prev.end) : null;
    }
    return null;
  };

  // ---------- scenes ----------
  const scenes = (spec.scenes || [])
    .map((sc, i) => {
      const start = map(sc.from, "in");
      const end = map(sc.to, "out");
      if (start == null || end == null || end <= start) {
        warnings.push(`scene ${i} (${sc.type}) ${sc.from}-${sc.to} falls outside the kept segments; skipped`);
        return null;
      }
      return { ...sc, i, start, end };
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start);
  for (let i = 1; i < scenes.length; i++)
    if (scenes[i].start < scenes[i - 1].end - 1e-3) warnings.push(`scenes ${scenes[i - 1].i} and ${scenes[i].i} overlap`);
  const sceneAt = (t) => scenes.find((s) => t >= s.start - 1e-3 && t < s.end - 1e-3);

  const html = [];
  const data = { theme, captions: [], images: [], cards: [], cuts: [] };
  const sfx = [];
  const addSfx = (type, at, extra = {}) => {
    const def = theme.sfx[type];
    if (!def) return warnings.push(`unknown sfx type "${type}"`);
    sfx.push({ type, at: r3(at), file: def.file, volume: extra.volume ?? def.volume, rate: extra.rate });
  };

  // camera clips — full screen, or inside the framed card (scientific channel)
  const F = theme.frame;
  const camW = F ? F.width - 2 * F.border : W;
  const camH = F ? F.height - 2 * F.border : H;
  html.push(F ? `<div id="cam" class="framed"><div class="frame-dots"></div><div class="frame-card"><div class="frame-inner">` : `<div id="cam">`);
  for (const s of segments) {
    const box = frameBox(src, s, camW, camH);
    html.push(
      `  <video id="seg-${s.i}" class="clip" src="${spec.source || "media/source.mp4"}" data-start="${r3(s.start)}" data-duration="${r3(s.end - s.start)}" data-media-start="${r3(s.in)}" data-track-index="0" data-has-audio="true" data-volume="${spec.voiceVolume ?? 1}"${F ? " data-layout-allow-overflow" : ""} playsinline style="left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px"></video>`,
    );
  }
  if (F)
    html.push(
      `</div></div><div class="frame-name"><div class="frame-pill"><span data-layout-allow-occlusion>${esc(kashida(F.name))}</span></div><div class="frame-mic">${MIC_SVG}</div></div>`,
    );
  html.push(`</div>`);

  // texture windows (everything that is not the sheikh's face gets the paper treatment)
  const texWindows = [];

  for (const sc of scenes) {
    const dur = r3(sc.end - sc.start);
    const dir = sc.motion || "left";
    const prevScene = scenes.find((o) => Math.abs(o.end - sc.start) < 1e-3);
    const nextScene = scenes.find((o) => Math.abs(o.start - sc.end) < 1e-3);
    if (!prevScene && sc.start > 0.01 && sc.type === "images") data.cuts.push({ at: sc.start, kind: "out", dir });
    if (!nextScene && sc.end < total - 0.01) data.cuts.push({ at: sc.end, kind: "in", dir });

    if (sc.type === "paper") {
      html.push(`<div id="paper-${sc.i}" class="clip scene-paper" data-start="${sc.start}" data-duration="${dur}" data-track-index="2"></div>`);
      texWindows.push({ start: sc.start, end: sc.end, grunge: null });
    } else if (sc.type === "images") {
      const list = (sc.images || [])
        .map((im, k) => ({ ...im, k, startT: k === 0 ? sc.start : map(im.at, "in") }))
        .sort((a, b) => a.startT - b.startT);
      list.forEach((im, k) => {
        const start = r3(Math.max(sc.start, im.startT));
        const end = r3(k + 1 < list.length ? list[k + 1].startT : sc.end);
        if (end <= start) return warnings.push(`image ${im.id} has no screen time`);
        const file = findImage(reelDir, im.id);
        const wrap = `mm-${im.id}`;
        let media;
        if (!file) {
          warnings.push(`missing image images/${im.id}.* (see IMAGE_PROMPTS.md) — showing a placeholder`);
          media = `<div id="media-${im.id}" class="clip img-missing" data-start="${start}" data-duration="${r3(end - start)}" data-track-index="3"><b>${esc(im.id)}</b><span>${esc((im.prompt || "").slice(0, 160))}</span></div>`;
        } else if (/\.(mp4|mov)$/i.test(file)) {
          media = `<video id="media-${im.id}" class="clip" src="images/${file}" data-start="${start}" data-duration="${r3(end - start)}" data-media-start="${im.mediaStart || 0}" data-track-index="3" muted playsinline></video>`;
        } else {
          media = `<img id="media-${im.id}" class="clip" src="images/${file}" data-start="${start}" data-duration="${r3(end - start)}" data-track-index="3" alt="" />`;
        }
        html.push(`<div class="mm" id="${wrap}">${media}</div>`);
        const isLast = k === list.length - 1;
        data.images.push({
          wrap,
          start,
          end,
          dir: im.motion || dir,
          in: k === 0 && prevScene ? "cut" : "mm",
          out: isLast ? (nextScene ? "cut" : "mm") : "mm",
        });
        if (theme.autoSfx.shutterOnImage && im.sfx !== false) addSfx("shutter", start);
      });
      if (theme.textures.brollScrim > 0)
        html.push(`<div id="scrim-${sc.i}" class="clip broll-scrim" data-start="${sc.start}" data-duration="${dur}" data-track-index="4"></div>`);
      texWindows.push({ start: sc.start, end: sc.end, grunge: "grunge-light.jpg", opacity: theme.textures.imageGrungeOpacity });
    } else if (sc.type === "card") {
      const id = `card-${sc.i}`;
      const lines = sc.lines || [];
      const autoStart = sc.start + theme.card.growDur + 0.15;
      const lineData = [];
      let hlBar = null;
      const linesHtml = lines
        .map((ln, li) => {
          const text = typeof ln === "string" ? ln : ln.text;
          const at = typeof ln === "object" && ln.at != null ? map(ln.at, "in") : r3(autoStart + li * 0.45);
          const lid = `${id}-l${li}`;
          lineData.push({ id: lid, at });
          let wi = 0;
          const word = (w) => `<span class="w" data-i="${wi++}">${esc(kashida(w))}</span>`;
          const parts = text.split(/(\[\[.*?\]\])/).filter(Boolean);
          const inner = parts
            .map((p) => {
              const m = p.match(/^\[\[(.*)\]\]$/);
              const words = (m ? m[1] : p).trim().split(/\s+/).filter(Boolean);
              if (!m) return words.map(word).join("");
              hlBar = `${id}-hl`;
              return `<span class="hl"><span class="hl-bar" id="${hlBar}"></span>${words.map(word).join("")}</span>`;
            })
            .join("");
          return `<div class="card-line" id="${lid}">${inner}</div>`;
        })
        .join("");
      html.push(
        `<div id="${id}" class="clip scene-card" data-start="${sc.start}" data-duration="${dur}" data-track-index="2"><div class="card-stage"><div class="card-box" id="${id}-box"><img class="card-tex" src="assets/textures/grunge-light.jpg" alt="" /><div class="card-text">${linesHtml}</div></div></div></div>`,
      );
      let highlight = null;
      if (sc.highlight && hlBar) {
        const lastLine = lineData[lineData.length - 1];
        const at = sc.highlight.at != null ? map(sc.highlight.at, "in") : r3(lastLine.at + 0.8);
        const hdur = sc.highlight.dur || theme.card.highlightDur;
        highlight = { bar: hlBar, at, dur: hdur };
        if (theme.autoSfx.markerOnHighlight) addSfx("marker", at, { rate: Math.min(2, Math.max(0.5, 1.24 / hdur)) });
      } else if (hlBar) {
        const lastLine = lineData[lineData.length - 1];
        highlight = { bar: hlBar, at: r3(lastLine.at + 0.8), dur: theme.card.highlightDur };
        if (theme.autoSfx.markerOnHighlight) addSfx("marker", highlight.at, { rate: Math.min(2, Math.max(0.5, 1.24 / highlight.dur)) });
      }
      data.cards.push({ box: `${id}-box`, start: sc.start, lines: lineData, highlight });
      texWindows.push({ start: sc.start, end: sc.end, grunge: null });
    } else {
      warnings.push(`unknown scene type "${sc.type}"`);
    }
  }

  // textures: grunge (darken, under text) + grit video (screen, over text), tiled in 10s pieces
  texWindows.forEach((w, i) => {
    const d = r3(w.end - w.start);
    // paper/card scenes carry their grunge in their own background; images get a full-frame darken layer
    if (w.grunge)
      html.push(
        `<img id="tex-grunge-${i}" class="clip tex-grunge" src="assets/textures/${w.grunge}" data-start="${w.start}" data-duration="${d}" data-track-index="4" style="opacity:${w.opacity}" alt="" />`,
      );
    for (let t = w.start, k = 0; t < w.end - 0.01; t += 10, k++) {
      const pd = r3(Math.min(10, w.end - t));
      html.push(
        `<video id="tex-grit-${i}-${k}" class="clip tex-grit" src="assets/textures/grit.mp4" data-start="${r3(t)}" data-duration="${pd}" data-media-start="0" data-track-index="7" muted playsinline></video>`,
      );
    }
  });

  // ---------- captions ----------
  const chunks = (spec.captions || [])
    .map((c, i) => {
      const p = parseCaption(c);
      const words = p.words
        .map((w) => ({ ...w, t: w.t == null ? null : map(w.t, "in") }))
        .filter((w) => w.nl || w.t != null);
      const start = map(c.t ?? p.words[0]?.t, "in");
      if (start == null || !words.some((w) => !w.nl)) {
        warnings.push(`caption ${i} "${c.text}" is outside the kept segments; dropped`);
        return null;
      }
      const lastT = Math.max(...words.filter((w) => !w.nl).map((w) => w.t));
      let end = c.end != null ? map(c.end, "out") : r3(lastT + 0.9);
      if (end == null || end <= start) end = r3(lastT + 0.6);
      return { src: c, i, start, end, words };
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start);
  // picture cuts: scene edges + every image change inside an images scene
  const boundaries = [...scenes.flatMap((s) => [s.start, s.end]), ...data.images.map((im) => im.start)];
  chunks.forEach((c, k) => {
    const next = chunks[k + 1];
    if (next && next.start - c.end < 0.6) c.end = next.start; // continuous speech: hold until the next caption
    if (next && c.end > next.start) c.end = next.start;
    // never let a caption fade across a picture cut (face <-> b-roll): hard-cut it at the boundary
    const b = boundaries.find((x) => x > c.start + 0.05 && x <= c.end + theme.chunkOut.dur + 1e-3);
    if (b != null) {
      c.end = r3(Math.min(c.end, b));
      c.src = { ...c.src, cut: true };
    }
  });

  chunks.forEach((c, k) => {
    const sc = sceneAt(c.start);
    const style = c.src.style || (!sc ? "face" : sc.type === "images" ? "broll" : sc.type === "paper" ? "paper" : "hidden");
    if (style === "hidden") return;
    const isScene = style !== "face";
    const fontKey = style === "paper" ? theme.sceneCaption.paperFont : style === "broll" ? theme.sceneCaption.brollFont : "caption";
    const font = theme.fonts[fontKey];
    const weight = theme.fonts[fontKey + "Weight"];
    const SC = theme.sceneCaption;
    const size = style === "paper" ? SC.paperSize : isScene ? SC.size : theme.caption.size;
    const emSize = style === "paper" ? SC.paperEmSize : isScene ? SC.emSize : theme.caption.emSize;
    const y = c.src.y ?? (isScene ? theme.sceneCaption.y : theme.caption.y);
    const echo = c.src.echo ?? isScene;
    const fade = !c.src.cut;
    const id = `cap-${k}`;
    const layerCount = echo ? 1 + theme.echo.copies : 1;
    const wordsHtml = c.words
      .map((w, wi) =>
        w.nl
          ? `<span class="nl"></span>`
          : `<span class="w${w.em ? " em" : ""}" data-i="${wi}"${w.em ? ` style="font-size:${emSize}px"` : ""}>${esc(kashida(w.text))}</span>`,
      )
      .join("");
    const layers = Array.from({ length: layerCount }, (_, L) => `<div class="cap-layer${L ? " echo" : ""}" data-k="${L}"${L ? ' aria-hidden="true"' : ""}>${wordsHtml}</div>`)
      .reverse() // echo copies first so the main layer paints on top
      .join("");
    const dur = r3(Math.min(total, c.end + (fade ? theme.chunkOut.dur : 0)) - c.start);
    html.push(
      `<div id="${id}" class="clip cap cap-${style}" data-start="${c.start}" data-duration="${dur}" data-track-index="5"><div class="cap-pos" id="${id}-pos" style="top:${y}px"><div class="cap-line" data-layout-allow-overlap="true" style="font-size:${size}px;max-width:${theme.caption.maxWidth}px">${layers}</div></div></div>`,
    );
    data.captions.push({
      id,
      pos: `${id}-pos`,
      start: c.start,
      end: c.end,
      fade,
      font,
      weight,
      size,
      emSize,
      words: c.words.map((w) => ({ text: w.nl ? "" : kashida(w.text), t: w.t, em: !!w.em, keep: !!w.keep, nl: !!w.nl })),
    });
    if (style === "paper" && theme.autoSfx.typewriterOnPaperWords && c.src.sfx !== false)
      c.words.filter((w) => !w.nl && !w.keep).forEach((w) => addSfx("typewriter", w.t));
  });

  // ---------- tatweel hygiene (team rule: the reference uses a visible tatweel in most captions) ----------
  {
    const NON_JOIN = "اأإآٱدذرزوؤةءى";
    const shown = data.captions.filter((c) => !c.words.some((w) => /[﴿﴾]/.test(w.text)) && c.words.filter((w) => !w.nl).length >= 2);
    const withT = shown.filter((c) => c.words.some((w) => w.text.includes("ـ")));
    if (shown.length && withT.length / shown.length < 0.6)
      warnings.push(`tatweel in only ${withT.length}/${shown.length} multi-word captions — the style wants one (on the key or last word) in most captions`);
    for (const c of spec.captions || []) {
      for (const tok of String(c.text || "").split(/\s+/)) {
        const w = tok.replace(/[*^]/g, "");
        if ((w.match(/ـ+/g) || []).length > 1) warnings.push(`"${w}": one tatweel per word`);
        const i = w.indexOf("ـ");
        if (i > 0 && NON_JOIN.includes(w[i - 1])) warnings.push(`"${w}": tatweel after «${w[i - 1]}», which cannot connect — move it one joint earlier`);
        if (i === 0 || (i > 0 && i === w.length - 1)) warnings.push(`"${w}": tatweel must sit inside the word`);
      }
      const n = (String(c.text || "").match(/ـ/g) || []).length;
      if (n > 2) warnings.push(`caption "${c.text}": ${n} tatweels — max 2 per caption`);
    }
  }

  // ---------- manual sfx ----------
  for (const s of spec.sfx || []) {
    const at = map(s.at, "in");
    if (at == null) {
      warnings.push(`sfx ${s.type} at ${s.at} is outside the kept segments`);
      continue;
    }
    addSfx(s.type, at, { volume: s.volume, rate: s.dur ? 1.24 / s.dur : undefined });
  }
  sfx.sort((a, b) => a.at - b.at);
  sfx.forEach((s, i) => {
    const len = sfxLength(s.file) / (s.rate || 1);
    const dur = r3(Math.min(len, total - s.at));
    if (dur <= 0) return;
    html.push(
      `<audio id="sfx-${i}-${s.type}" src="assets/sfx/${s.file}" data-start="${s.at}" data-duration="${dur}" data-track-index="${10 + (i % 4)}" data-volume="${s.volume}"${s.rate ? ` data-playback-rate="${r3(s.rate)}"` : ""}></audio>`,
    );
  });

  // ---------- top bar ----------
  const series = spec.series ?? "";
  const label = series
    ? `<div class="label"><div class="label-sq"></div><div class="label-text" id="series-label">${series
        .trim()
        .split(/\s+/)
        .map((w) => `<b class="w">${esc(kashida(w))}</b>`) // <b>, so check.mjs can recognise the label by tag
        .join("")}</div><div class="label-bar"></div></div>`
    : "";
  html.push(
    `<div id="topbar" class="clip topbar" data-start="0" data-duration="${total}" data-track-index="8">${label}<img class="logo" src="assets/brand/logo-white.svg" alt="" /></div>`,
  );
  const sz = theme.safeZone;
  html.push(
    `<div id="guides" class="clip guides" data-start="0" data-duration="${total}" data-track-index="9"><div style="left:0;right:0;top:0;height:${sz.top}px"></div><div style="left:0;right:0;bottom:0;height:${sz.bottom}px"></div><div style="left:0;top:${sz.top}px;bottom:${sz.bottom}px;width:${sz.left}px"></div><div style="right:0;top:${sz.top}px;bottom:${sz.bottom}px;width:${sz.right}px"></div></div>`,
  );

  // ---------- write ----------
  const out = page({ spec, theme, total, body: html.join("\n"), data });
  fs.writeFileSync(path.join(reelDir, "index.html"), out);
  const prompts = writePrompts(reelDir, spec, ROOT);
  const missing = warnings.filter((w) => w.startsWith("missing image")).length;
  const summary = {
    reel: path.relative(ROOT, reelDir),
    duration: total,
    segments: segments.length,
    captions: data.captions.length,
    scenes: scenes.map((s) => `${s.type} ${s.start}-${s.end}`),
    sfx: sfx.length,
    images: prompts.count,
    missingImages: missing,
    warnings,
  };
  if (!quiet) console.log(JSON.stringify(summary, null, 2));
  return summary;
}

// ---------- helpers ----------
function frameBox(src, s, W, H) {
  const scale = Math.max(W / src.width, H / src.height) * (s.zoom || 1);
  const width = Math.round(src.width * scale);
  const height = Math.round(src.height * scale);
  const left = Math.round(Math.min(0, Math.max(W - width, W / 2 - (s.x ?? 0.5) * width)));
  const top = Math.round(Math.min(0, Math.max(H - height, H / 2 - (s.y ?? 0.5) * height)));
  return { left, top, width, height };
}

const MIC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="8.4" y="2" width="7.2" height="12.6" rx="3.6" fill="currentColor" stroke="none"/><path d="M5.6 10.6a6.4 6.4 0 0 0 12.8 0M12 17v4.2M8.2 21.2h7.6"/></svg>`;

function probe(file) {
  if (!fs.existsSync(file)) throw new Error(`source video not found: ${file}`);
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file], { encoding: "utf8" });
  const j = JSON.parse(out);
  return { width: j.streams[0].width, height: j.streams[0].height, duration: Number(j.format.duration) };
}

const sfxLenCache = {};
function sfxLength(file) {
  if (sfxLenCache[file]) return sfxLenCache[file];
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(ROOT, "library/sfx", file)], { encoding: "utf8" });
  return (sfxLenCache[file] = Number(out.trim()));
}

function findImage(reelDir, id) {
  const dir = path.join(reelDir, "images");
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  for (const ext of IMAGE_EXTS) {
    const hit = files.find((f) => f.toLowerCase() === (id + ext).toLowerCase());
    if (hit) return hit;
  }
  return null;
}

function copyAssets(reelDir) {
  const a = path.join(reelDir, "assets");
  const pairs = [
    ["brand/fonts", "fonts"],
    ["brand/logo-white.svg", "brand/logo-white.svg"],
    ["library/sfx", "sfx"],
    ["library/textures/grunge.jpg", "textures/grunge.jpg"],
    ["library/textures/grunge-light.jpg", "textures/grunge-light.jpg"],
    ["library/textures/grit.mp4", "textures/grit.mp4"],
  ];
  for (const [from, to] of pairs) {
    const s = path.join(ROOT, from);
    const d = path.join(a, to);
    fs.mkdirSync(path.dirname(d), { recursive: true });
    if (fs.statSync(s).isDirectory()) {
      fs.mkdirSync(d, { recursive: true });
      for (const f of fs.readdirSync(s)) {
        const sf = path.join(s, f);
        if (fs.statSync(sf).isFile()) copyIfChanged(sf, path.join(d, f));
      }
    } else copyIfChanged(s, d);
  }
}
function copyIfChanged(s, d) {
  if (fs.existsSync(d) && fs.statSync(d).size === fs.statSync(s).size) return;
  fs.copyFileSync(s, d);
}

// one typed tatweel → theme.tatweelRepeat glyphs (the fonts' kashida is too narrow to read on its own)
let TATWEEL = 1;
// Also: Western digits → Arabic-Indic (٠-٩), which is what Arabic captions use and which the trial font renders.
function kashida(s) {
  return String(s)
    .replace(/ـ+/g, "ـ".repeat(TATWEEL))
    .replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function deepMerge(a, b) {
  const out = Array.isArray(a) ? [...a] : { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" ? deepMerge(a[k], v) : v;
  }
  return out;
}

function cssVars(t) {
  const rad = (t.shadow.angle * Math.PI) / 180;
  const dx = r3(Math.sin(rad) * t.shadow.distance);
  const dy = r3(-Math.cos(rad) * t.shadow.distance);
  const c = t.colors;
  const v = {
    "--w": `${t.width}px`,
    "--h": `${t.height}px`,
    "--brown": c.brown,
    "--cream": c.cream,
    "--caption-text": c.captionText,
    "--scene-text": c.sceneText,
    "--emphasis": c.emphasis,
    "--card-text": c.cardText,
    "--highlight": c.highlight,
    "--card-bg": c.cardBg,
    "--card-tex-opacity": t.card.textureOpacity,
    "--word-gap": `${t.caption.wordGap}em`,
    // Naskh is the fallback so glyphs Arsenica lacks (ﷺ U+FDFA) still render in a house font
    "--font-caption": `"${t.fonts.caption}", "${t.fonts.scene}"`,
    "--font-caption-weight": t.fonts.captionWeight,
    "--font-scene": `"${t.fonts.scene}"`,
    "--font-scene-weight": t.fonts.sceneWeight,
    "--font-label": `"${t.fonts.label}", "${t.fonts.scene}"`,
    "--font-label-weight": t.fonts.labelWeight,
    "--shadow-dx": `${dx}px`,
    "--shadow-dy": `${dy}px`,
    "--shadow-blur": `${t.shadow.softness / 2}px`,
    "--shadow-opacity": t.shadow.opacity,
    "--grit-opacity": t.textures.gritOpacity,
    "--scrim-opacity": t.textures.brollScrim ?? 0,
    "--scene-y": `${t.sceneCaption.y}px`,
    "--card-w": `${t.card.width}px`,
    "--card-h": `${t.card.height}px`,
    "--card-r": `${t.card.radius}px`,
    "--card-text-size": `${t.card.textSize}px`,
    "--card-line-gap": t.card.lineGap,
    "--logo-w": `${t.topBar.logoWidth}px`,
    "--logo-top": `${t.topBar.logoTop}px`,
    "--logo-right": `${t.topBar.logoRight}px`,
    "--label-left": `${t.topBar.labelLeft}px`,
    "--label-top": `${t.topBar.labelTop}px`,
    "--label-size": `${t.topBar.labelSize}px`,
  };
  const F = t.frame;
  if (F)
    Object.assign(v, {
      "--frame-bg": F.bg,
      "--frame-glow": F.bgGlow,
      "--frame-left": `${F.left}px`,
      "--frame-top": `${F.top}px`,
      "--frame-w": `${F.width}px`,
      "--frame-h": `${F.height}px`,
      "--frame-r": `${F.radius}px`,
      "--frame-border": `${F.border}px`,
      "--frame-name-font": `"${F.nameFont}", "${t.fonts.label}"`,
      "--frame-name-size": `${F.nameSize}px`,
      "--frame-name-color": F.nameColor,
      "--pill-top": `${F.pillTop}px`,
      "--pill-left": `${F.pillLeft}px`,
      "--pill-right": `${F.pillRight}px`,
      "--pill-h": `${F.pillHeight}px`,
      "--mic-size": `${F.micSize}px`,
      "--dots-right": `${F.dots.right}px`,
      "--dots-top": `${F.dots.top}px`,
      "--dots-w": `${F.dots.cols * F.dots.gap}px`,
      "--dots-h": `${F.dots.rows * (F.dots.gapY ?? F.dots.gap)}px`,
      "--dots-gap": `${F.dots.gap}px ${F.dots.gapY ?? F.dots.gap}px`,
    });
  return `:root{${Object.entries(v)
    .map(([k, val]) => `${k}:${val}`)
    .join(";")}}`;
}

function page({ spec, theme, total, body, data }) {
  const css = fs.readFileSync(path.join(ROOT, "lib/reel.css"), "utf8");
  const runtime = fs.readFileSync(path.join(ROOT, "lib/runtime.js"), "utf8");
  const vars = [{ id: "showGuides", type: "boolean", label: "Show safe-zone guides (preview only)", default: false }];
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<!doctype html>
<!-- GENERATED by scripts/build.mjs from reel.json — edit reel.json (or lib/), then rebuild. Manual edits here are overwritten. -->
<html lang="ar" data-resolution="portrait" data-composition-variables='${JSON.stringify(vars)}'>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${theme.width}, height=${theme.height}" />
    <title>${esc(spec.title || spec.slug || "reel")}</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      /* Arsenica is a TRIAL font: its Latin digits 0-9 are "TRIAL" stamps, so they are excluded here and fall back to Naskh */
      @font-face { font-family: "Arsenica"; src: url("assets/fonts/arsenica-bold.ttf") format("truetype"); font-weight: 700; unicode-range: U+0000-002F, U+003A-10FFFF; }
      @font-face { font-family: "Arsenica"; src: url("assets/fonts/arsenica-regular.ttf") format("truetype"); font-weight: 400; unicode-range: U+0000-002F, U+003A-10FFFF; }
      @font-face { font-family: "KA Typical Naskh"; src: url("assets/fonts/ka-typical-naskh.ttf") format("truetype"); font-weight: 400; }
      ${cssVars(theme)}
${css}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${theme.width}" data-height="${theme.height}">
${body}
    </div>
    <script id="reel-data" type="application/json">${json}</script>
    <script>
${runtime}
    </script>
  </body>
</html>
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("usage: node scripts/build.mjs reels/<slug>");
    process.exit(1);
  }
  try {
    build(dir);
  } catch (e) {
    console.error(`build failed: ${e.message}`);
    process.exit(1);
  }
}

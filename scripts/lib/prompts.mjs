// Writes reels/<slug>/IMAGE_PROMPTS.md — one generation prompt per b-roll image, with the file name
// the user must save it as. Called by build.mjs on every build so the file always matches reel.json.
import fs from "node:fs";
import path from "node:path";
import { parseCaption } from "./captions.mjs";

const EXTS = [".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mov"];

const mmss = (t) => {
  const m = Math.floor(t / 60);
  const s = (t - m * 60).toFixed(1).padStart(4, "0");
  return `${String(m).padStart(2, "0")}:${s}`;
};

export function writePrompts(reelDir, spec, ROOT) {
  const style = JSON.parse(fs.readFileSync(path.join(ROOT, "lib/image-style.json"), "utf8"));
  const suffix = spec.imageStyle?.styleSuffix ?? style.styleSuffix;
  const negative = spec.imageStyle?.negative ?? style.negative;
  const slug = path.basename(reelDir);
  const imgDir = path.join(reelDir, "images");
  const files = fs.existsSync(imgDir) ? fs.readdirSync(imgDir) : [];

  // every caption word with its source time, to quote what is said while each image is on screen
  const spoken = (spec.captions || []).flatMap((c) => parseCaption(c).words.filter((w) => !w.nl && !w.keep));

  const items = [];
  for (const sc of spec.scenes || []) {
    if (sc.type !== "images") continue;
    const list = [...(sc.images || [])].sort((a, b) => (a.at ?? sc.from) - (b.at ?? sc.from));
    list.forEach((im, k) => {
      const from = k === 0 ? sc.from : im.at;
      const to = k + 1 < list.length ? list[k + 1].at : sc.to;
      const said = spoken
        .filter((w) => w.t >= from - 0.05 && w.t < to)
        .map((w) => w.text)
        .join(" ");
      const found = files.find((f) => EXTS.some((e) => f.toLowerCase() === (im.id + e).toLowerCase()));
      items.push({ ...im, from, to, said, found });
    });
  }

  const lines = [];
  lines.push(`# Image prompts — ${slug}`);
  lines.push("");
  if (!items.length) {
    lines.push("This reel has no b-roll images yet.");
  } else {
    const missing = items.filter((i) => !i.found).length;
    const redo = items.filter((i) => i.found && i.redo).length;
    lines.push(`**${items.length} image(s), ${missing} still missing${redo ? `, ${redo} to regenerate (🔁 — replace the current file, same name)` : ""}.**`);
    lines.push("");
    lines.push("## How to use this file");
    lines.push("");
    lines.push(`1. Generate each image below (Gemini / Midjourney / GPT Image / Flux…). Format: **${style.aspect}**, ${style.size}.`);
    lines.push("2. For historical topics, if your tool accepts a style reference, you may attach 1–2 images from `library/reference-images/`. Keep the look bright and warm — not dark or gothic.");
    lines.push(`3. Save each result into **\`reels/${slug}/images/\`** with the **exact file name** shown in its heading (\`.png\`, \`.jpg\` or \`.webp\` are all fine — only the name before the dot matters). A short clip (\`.mp4\`) with the same name also works.`);
    lines.push("4. Tell Claude “the images are ready” — it rebuilds the reel and the placeholders are replaced.");
    lines.push("");
    lines.push("**Always avoid (negative prompt):** " + negative);
    lines.push("");
    for (const r of style.rules) lines.push(`- ${r}`);
    lines.push("");
    items.forEach((im, n) => {
      lines.push(`---`);
      lines.push("");
      const status = !im.found ? "⏳ missing" : im.redo ? "🔁 regenerate (current " + im.found + " was rejected" + (typeof im.redo === "string" ? ": " + im.redo : "") + ")" : "✅ found (" + im.found + ")";
      lines.push(`## ${n + 1}. \`${im.id}.png\` ${status}`);
      lines.push("");
      lines.push(`- **On screen:** ${mmss(im.from)} → ${mmss(im.to)} of the source (${(im.to - im.from).toFixed(1)}s)`);
      if (im.said) lines.push(`- **Said meanwhile:** «${im.said}»`);
      if (im.note) lines.push(`- **Idea:** ${im.note}`);
      lines.push("");
      lines.push("Prompt:");
      lines.push("");
      lines.push("```text");
      lines.push(`${(im.prompt || "TODO: describe the image").trim().replace(/\.$/, "")}. ${suffix}.`);
      lines.push("```");
      lines.push("");
    });
  }
  fs.writeFileSync(path.join(reelDir, "IMAGE_PROMPTS.md"), lines.join("\n"));
  return { count: items.length, missing: items.filter((i) => !i.found).length };
}

// Caption helpers: parse the caption markup used in reel.json, and auto-chunk a word transcript.
//
// Caption markup (the "text" field of a caption):
//   *word*   emphasis: brand accent colour + a bigger size (style rule: 70 → 76)
//   ^word    keep: the word stays exactly where it was in the previous caption (fixed-word trick)
//   /        line break (only for the rare 2-line caption)
// "times" holds one source time per word (excluding "/"). If the count does not match the words,
// the words are spread evenly between "t" and "end".

const R3 = (n) => Math.round(n * 1000) / 1000;

export function parseCaption(c) {
  const tokens = String(c.text || "").trim().split(/\s+/).filter(Boolean);
  const words = [];
  for (const tok of tokens) {
    if (tok === "/") {
      words.push({ nl: true });
      continue;
    }
    let text = tok;
    let keep = false;
    let em = false;
    if (text.startsWith("^")) {
      keep = true;
      text = text.slice(1);
    }
    // emphasis may sit inside punctuation or Quran brackets: *word*؟  ﴿*word*﴾  «*word*»
    const m = text.match(/^([﴿«(]*)\*(.+)\*([؟?!.,،:﴾»)]*)$/);
    if (m) {
      em = true;
      text = m[1] + m[2] + m[3];
    }
    words.push({ text, keep, em });
  }
  const real = words.filter((w) => !w.nl);
  const times = Array.isArray(c.times) ? c.times : null;
  if (times && times.length === real.length) {
    real.forEach((w, i) => (w.t = times[i]));
  } else {
    const t0 = c.t ?? (times && times[0]) ?? 0;
    const span = (c.end ?? t0 + 0.35 * real.length) - t0;
    const step = real.length > 1 ? Math.max(0.12, (span - 0.25) / real.length) : 0;
    real.forEach((w, i) => (w.t = R3(t0 + i * step)));
  }
  real.filter((w) => w.keep).forEach((w) => (w.t = c.t ?? w.t));
  return { words };
}

// Words that should not end a caption: a chunk ending on them reads as cut off mid-thought.
const WEAK_END = new Set(
  "و في من على عن إلى الى الي أن ان إن لو ما لا لم لن قد يا ثم أو او بل مثل عند مع كل حتى لكن هذا هذه ذلك تلك الذي التي اللي اللى ده دي اللي لما لأن لان بس كمان يعني".split(
    " ",
  ),
);

const PUNCT_END = /[.!؟?،,:؛]$/;

export function cleanWord(text) {
  // keep the Arabic question mark, drop other punctuation whisper adds
  return text.replace(/[.,!،:؛"«»]/g, "").replace(/\?$/, "؟").trim();
}

// words: [{ text, start, end }] in SOURCE seconds → captions [{ t, end, text, times }]
export function autoChunk(words, { maxWords = 4, idealWords = 3, maxChars = 24, pause = 0.45 } = {}) {
  const out = [];
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({
      t: R3(cur[0].start),
      end: R3(cur[cur.length - 1].end + 0.25),
      text: cur.map((w) => w.clean).join(" "),
      times: cur.map((w) => R3(w.start)),
    });
    cur = [];
  };
  const list = words.map((w) => ({ ...w, clean: cleanWord(w.text) })).filter((w) => w.clean);
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    cur.push(w);
    const next = list[i + 1];
    const chars = cur.reduce((n, x) => n + x.clean.length + 1, 0);
    const gap = next ? next.start - w.end : Infinity;
    const punct = PUNCT_END.test(w.text);
    const full = cur.length >= maxWords || chars >= maxChars;
    const natural = cur.length >= idealWords && (gap > 0.22 || (next && chars + next.clean.length > maxChars));
    if (!next || gap > pause || punct || full || natural) {
      // don't leave a weak word dangling at the end — push it to the next caption
      if (next && cur.length > 1 && WEAK_END.has(cur[cur.length - 1].clean) && gap <= pause && !punct) {
        const carry = cur.pop();
        flush();
        cur.push(carry);
      } else flush();
    }
  }
  flush();
  return out;
}

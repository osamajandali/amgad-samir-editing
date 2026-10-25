/* Amjad Samir reel runtime.
   Reads the timeline data that build.mjs embeds in <script id="reel-data"> and builds the one
   paused GSAP timeline HyperFrames seeks. All times in the data are already TIMELINE seconds.
   Every animation is posterized to theme.posterizeFps (the After Effects "Posterize Time 12"). */
(function () {
  const REEL = JSON.parse(document.getElementById("reel-data").textContent);
  const T = REEL.theme;
  const POST = T.posterizeFps;

  // Posterize Time: hold each value for 1/POST seconds, like AE's Posterize Time effect.
  function post(ease, dur) {
    const base = gsap.parseEase(ease || "none");
    const n = Math.max(1, Math.round(dur * POST));
    return (p) => (p >= 1 ? 1 : base(Math.floor(p * n) / n));
  }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function build() {
    const tl = gsap.timeline({ paused: true });
    const vars = (window.__hyperframes && window.__hyperframes.getVariables && window.__hyperframes.getVariables()) || {};
    if (vars.showGuides) tl.set(".guides", { opacity: 1 }, 0);

    topBar(tl);
    REEL.cuts.forEach((c) => camMotion(tl, c));
    REEL.images.forEach((im) => imageMotion(tl, im));
    REEL.cards.forEach((c) => card(tl, c));
    alignKeptWords();
    REEL.captions.forEach((c) => caption(tl, c));

    window.__timelines["main"] = tl;
  }

  // ---------- top bar: white bar wipes in, then the series label slides up word by word ----------
  function topBar(tl) {
    const bar = $(".label-bar");
    if (!bar) return;
    const d1 = 0.7;
    tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: d1, ease: post("power2.out", d1) }, 0.05);
    tl.set(bar, { opacity: 0 }, 0.85);
    tl.fromTo(".label-sq", { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.85);
    $$(".label-text .w").forEach((w, i) => {
      const d = T.wordIn.dur;
      tl.fromTo(w, { y: T.wordIn.dy * 0.6, opacity: 0 }, { y: 0, opacity: 1, duration: d, ease: post(T.wordIn.ease, d) }, 0.85 + i * 0.08);
    });
  }

  // ---------- match motion (the "M - Slide" presets): short blurred glide across a cut ----------
  // scale needed so a layer shifted by `dist` % never uncovers its edge (what is underneath must not show)
  const cover = (M) => Math.max(M.scale, 1 + (2 * M.dist) / 100 + 0.02);
  function mmIn(tl, el, at, dir) {
    const M = T.matchMotion;
    const from = { scale: cover(M), filter: `blur(${M.blur}px)` };
    const to = { scale: 1, filter: "blur(0px)", duration: M.inDur, ease: post("power3.out", M.inDur), immediateRender: false };
    axis(from, to, dir, M.dist); // arrives from +dist → 0
    tl.fromTo(el, from, to, at);
  }
  function mmOut(tl, el, at, dir) {
    const M = T.matchMotion;
    const from = { scale: 1, filter: "blur(0px)" };
    const to = { scale: cover(M), filter: `blur(${M.blur}px)`, duration: M.outDur, ease: post("power2.in", M.outDur), immediateRender: false };
    const sign = dir === "right" || dir === "down" ? -1 : 1;
    const key = dir === "up" || dir === "down" ? "yPercent" : "xPercent";
    from[key] = 0; // leaves 0 → −dist (same direction as the incoming glide)
    to[key] = -M.dist * sign;
    tl.fromTo(el, from, to, Math.max(0, at - M.outDur));
  }
  function axis(from, to, dir, dist) {
    const sign = dir === "right" || dir === "down" ? -1 : 1;
    const key = dir === "up" || dir === "down" ? "yPercent" : "xPercent";
    from[key] = dist * sign;
    to[key] = 0;
  }

  function camMotion(tl, c) {
    // c: { at, kind: "out" | "in", dir }
    const cam = $("#cam");
    if (c.kind === "in") mmIn(tl, cam, c.at, c.dir);
    else {
      mmOut(tl, cam, c.at, c.dir);
      tl.set(cam, { xPercent: 0, yPercent: 0, scale: 1, filter: "blur(0px)" }, c.at + 0.001);
    }
  }

  function imageMotion(tl, im) {
    const el = document.getElementById(im.wrap);
    if (im.in !== "cut") mmIn(tl, el, im.start, im.dir);
    if (im.out === "mm") mmOut(tl, el, im.end, im.dir);
  }

  // ---------- hadith / quote card ----------
  function card(tl, c) {
    const C = T.card;
    const box = document.getElementById(c.box);
    tl.fromTo(
      box,
      { width: C.startWidth, height: C.startHeight },
      { width: C.width, height: C.height, duration: C.growDur, ease: post("power3.out", C.growDur) },
      c.start + 0.05,
    );
    c.lines.forEach((line) => {
      $$(`#${line.id} .w`).forEach((w, i) => {
        const d = T.wordIn.dur;
        tl.fromTo(w, { y: T.wordIn.dy * 0.7, opacity: 0 }, { y: 0, opacity: 1, duration: d, ease: post(T.wordIn.ease, d) }, line.at + i * 0.07);
      });
    });
    if (c.highlight) {
      const d = c.highlight.dur;
      tl.fromTo(
        `#${c.highlight.bar}`,
        { scaleX: 0 },
        { scaleX: 1, duration: d, ease: post("expo.out", d) },
        c.highlight.at,
      );
    }
  }

  // ---------- captions ----------
  // A word marked "keep" stays exactly where it was in the previous caption (the fixed-word trick).
  // Shift the whole new line so that word lands on the previous word's position.
  function alignKeptWords() {
    const ctx = document.createElement("canvas").getContext("2d");
    const lineGeom = (c) => {
      const words = c.words.filter((w) => !w.nl);
      if (c.words.some((w) => w.nl)) return null;
      const widths = words.map((w) => {
        const size = w.em ? c.emSize : c.size;
        ctx.font = `${c.weight} ${size}px "${c.font}"`;
        return ctx.measureText(w.text).width;
      });
      const gap = T.caption.wordGap * c.size;
      const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
      let right = T.width / 2 + total / 2; // RTL: first word sits on the right
      return words.map((w, i) => {
        const r = right;
        right -= widths[i] + gap;
        return { text: w.text, keep: w.keep, right: r, dx: 0 };
      });
    };
    let prev = null;
    REEL.captions.forEach((c) => {
      const g = lineGeom(c);
      if (g) g.forEach((w) => (w.dx = c.dx || 0));
      const kept = g && g.find((w) => w.keep);
      if (kept && prev) {
        const match = prev.find((w) => w.text === kept.text);
        if (match) {
          c.dx = match.right + match.dx - kept.right;
          document.getElementById(c.pos).style.left = `${c.dx}px`;
          g.forEach((w) => (w.dx = c.dx));
        }
      }
      prev = g;
    });
  }

  function caption(tl, c) {
    const E = T.echo;
    const W = T.wordIn;
    const layers = $$(`#${c.id} .cap-layer`);
    layers.forEach((layer) => {
      const k = Number(layer.dataset.k || 0);
      const lag = k * E.spacing;
      const peak = k === 0 ? 1 : E.opacity * Math.pow(E.decay, k - 1);
      $$(".w", layer).forEach((w) => {
        const word = c.words[Number(w.dataset.i)];
        if (word.keep) {
          tl.set(w, { opacity: peak }, c.start);
          return;
        }
        tl.fromTo(w, { y: W.dy, opacity: 0 }, { y: 0, opacity: peak, duration: W.dur, ease: post(W.ease, W.dur) }, word.t + lag);
      });
    });
    if (c.fade) {
      const O = T.chunkOut;
      tl.fromTo(
        `#${c.id} .cap-line`,
        { opacity: 1, y: 0 },
        { opacity: 0, y: O.dy, duration: O.dur, ease: post(O.ease, O.dur), immediateRender: false },
        c.end,
      );
    }
  }

  document.fonts.ready.then(build);
})();

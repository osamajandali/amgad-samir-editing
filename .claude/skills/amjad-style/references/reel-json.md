# `reel.json` reference

`reels/<slug>/reel.json` is the **only file you edit** for a reel. `node scripts/build.mjs reels/<slug>` turns it into `index.html` (HyperFrames composition), copies shared assets into `assets/`, and rewrites `IMAGE_PROMPTS.md`. Never hand-edit `index.html` — it is regenerated.

**All times are SOURCE seconds** — seconds into `media/source.mp4`, the same clock as `transcript.json`. Cutting/reordering `segments` never requires retiming anything else; the builder maps every time onto the edited timeline and drops what falls inside a removed gap (it warns).

A complete worked example: `docs/example-reel.json` (the reference reel rebuilt).

```jsonc
{
  "slug": "ashr-amal-afdal",            // folder name
  "title": "العمل في العشر أفضل من الجهاد", // for your notes / meta
  "series": "عشر ذي الحجة",              // the title the user gave when asked (top-left label); "" hides it
  "outputName": "العمل في العشر",          // final render file name (no .mp4) = the original video's file name; set by new-reel.mjs, used by render.mjs
  "channel": "general",                  // "general" = القناة العامة (face full screen) · "scientific" = القناة العلمية (crop of the source's own framed card)
  "source": "media/source.mp4",
  "framing": { "x": 0.5, "y": 0.5, "zoom": 1 },   // crop centre for a landscape source (0..1) + base zoom
  "voiceVolume": 1,                                 // optional

  "segments": [                          // kept source ranges, in play order (jump cuts)
    { "in": 0.0, "out": 6.4 },
    { "in": 7.1, "out": 15.0, "zoom": 1.12 },        // punch-in on alternate cuts
    { "in": 15.6, "out": 31.2, "x": 0.46 }           // per-segment framing override
  ],

  "captions": [
    { "t": 0.05, "end": 1.3, "text": "وكثير من الشباب", "times": [0.05, 0.51, 0.72] },
    { "t": 13.84, "end": 15.75, "text": "على *الجهاد* في سبيل الله", "times": [13.84, 14.15, 14.77, 14.98, 15.39] },
    { "t": 15.81, "end": 16.9, "text": "لثـواب الجهـاد", "times": [15.81, 16.32] },
    { "t": 16.94, "end": 18.0, "text": "وعظيم أجر ^الجهـاد", "times": [16.94, 17.46, 16.94] },
    { "t": 29.25, "end": 30.0, "text": "فأنت عملت إيه", "times": [29.25, 29.5, 29.8] },
    { "t": 30.02, "end": 31.6, "text": "في *العشـرة*؟", "times": [30.02, 30.18] }
  ],

  "scenes": [
    { "type": "images", "from": 2.35, "to": 7.15, "motion": "left", "images": [
        { "id": "b01", "at": 2.35, "prompt": "…", "note": "what this image means" },
        { "id": "b02", "at": 3.7,  "prompt": "…" }
    ]},
    { "type": "paper", "from": 7.15, "to": 12.2 },
    { "type": "card", "from": 24.85, "to": 29.2,
      "lines": ["قال ﷺ :", "ما من أيام العمل الصالح فيهن", "…", "قال: [[ولا الجهاد في سبيل الله]] ......"],
      "highlight": { "at": 27.6, "dur": 1.0 } }
  ],

  "sfx": [
    { "type": "clock", "at": 2.4 },
    { "type": "hit", "at": 14.15 },
    { "type": "hit", "at": 30.18, "volume": 0.3 }
  ],

  "theme": {}                             // per-reel overrides of lib/theme.json (rare)
}
```

## captions

| field | meaning |
| --- | --- |
| `t` | source time the caption appears (= first word) |
| `end` | source time it ends; held until the next caption when the gap is < 0.6 s |
| `text` | words separated by spaces. Markup: `*word*` emphasis · `^word` keep from previous caption · ` / ` line break (avoid — captions are one line) · one `ـ` = tatweel |
| `times` | one source time per word (not counting `/`). Wrong count → words are spread evenly between `t` and `end` |
| `style` | optional override: `face` · `broll` · `paper` · `hidden` (default comes from the scene under `t`; captions inside a `card` scene are hidden) |
| `y` | optional vertical centre in px (default 1225 face / 1060 scenes) |
| `echo` | optional true/false (default: on in scenes, off on the face) |
| `cut` | true = hard cut out instead of the soft fade |
| `sfx` | false = no automatic typewriter for this paper caption |

## scenes (cover the face; source times `from`→`to`, must not overlap)

- **`images`** — b-roll pictures. Each image: `id` (file `images/<id>.png|jpg|webp|mp4`), `at` (source time it cuts in; the first image starts at `from`), `prompt` (generation prompt, goes to IMAGE_PROMPTS.md), `note`, optional `motion` (`left` `right` `up` `down`), `redo: true | "reason"` to mark a rejected image the user must regenerate (remove it once the new file passes review), `sfx: false` to skip the shutter, `mediaStart` for a video clip. Missing files render as a labelled placeholder so the reel can be previewed before images exist.
- **`paper`** — brown paper background; captions inside switch to the Naskh echo style.
- **`card`** — hadith/quote card on paper. `lines`: strings (auto-timed 0.45 s apart after the card grows) or `{ "text", "at" }`. Wrap the phrase to highlight in `[[ ]]` (one per card). `highlight`: `{ "at", "dur" }` (default: 0.8 s after the last line, 1 s long).
- Optional `motion` on a scene sets the match-motion direction for its images.

## sfx (manual — automatic ones are added for you)

Types: `shutter` `clock` `typewriter` `hit` `marker` (see style-spec → Sound design). Fields: `at` (source s), optional `volume`, `dur` (stretch, marker only). Automatic: shutter on each image, typewriter on each paper word, marker on each card highlight (switch off globally with `theme.autoSfx`).

## channel

`"general"` or `"scientific"` — detected from the video by `new-reel.mjs` (project CLAUDE.md → "Channel"). The builder deep-merges `lib/theme.json` → `channels.<channel>` over the theme, then the reel's own `theme`. Scientific sources already carry the framed card, name pill and dots, so the channel only sets the crop (`framing.x` 0.802, written into the draft by `new-reel.mjs`), `punch: 1` (no zoom punch-ins in `tighten.mjs`) and face captions at y 1300 / max width 820, inside the card. A missing `channel` builds as general with a warning.

## theme overrides

Any key of `lib/theme.json`, deep-merged, e.g. `"theme": { "caption": { "y": 1180 } }` if the sheikh is framed lower in this video, or `"theme": { "tatweelRepeat": 2 }`.

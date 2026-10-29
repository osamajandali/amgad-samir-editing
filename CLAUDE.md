# Amjad Samir reels — editing toolkit

This folder turns raw videos of Sheikh Amjad Samir (أمجد سمير) into vertical reels in one fixed house style, rendered with **HyperFrames** (HTML → video). The person using it is not necessarily technical: they drop a video, you do the editing, they generate the b-roll images you ask for and approve the result.

## First questions for every new video: channel and title

When the user drops a video to edit (a trimmed reel or a long lecture), **before doing anything else ask two questions: which channel (القناة العامة or القناة العلمية) and what the video's title is.** Don't guess either from the file name or content.

**Ask them with the `AskUserQuestion` tool (the question window), not in chat text, as two separate questions in one call:**

1. **Channel** — question «القناة العامة ولا القناة العلمية؟», header `القناة`, options `القناة العامة` and `القناة العلمية` (no recommendation, no default).
2. **Title** — question «إيه عنوان الفيديو؟ (اكتبه في خانة Other)», header `العنوان`, options `بدون عنوان` (→ `--series ""`) and `سأكتبه` (→ ask again in the window with the same title question if they pick it without typing). The user types the real title in **Other**. Don't offer a title guessed from the file name or content.

Run nothing until both are answered.

The title is the text shown at the top-left of every frame (`reel.json` `"series"`, e.g. «ربع المهلكات ٣»); for a long video ask the channel once and the title for every reel you cut from it (one title question per reel, same window). The channel goes into `reel.json` as `"channel"`:

| Channel | `channel` | Look |
| --- | --- | --- |
| القناة العامة (general) | `"general"` | the house style as is: the Sheikh's face full screen |
| القناة العلمية (scientific) | `"scientific"` | same style, but the Sheikh's face sits in a thin gold-framed rounded card on near-black brown, with a «الشيخ / أمجد سمير» name pill and mic icon under it (reference: `library/reference-video/scientific-reel.mp4`, still: `docs/style-frames/scientific-channel-frame.jpg`). B-roll, paper and card scenes stay full screen. |

Values live in `lib/theme.json` → `channels`. `node scripts/new-reel.mjs … --channel general|scientific --series "<title>"` writes both into the draft and refuses to run without them.

**Final file name = the original video's file name.** `new-reel.mjs` records it in `reel.json` `"outputName"` (a second reel cut from the same file gets `"<name> - 2"`), and `node scripts/render.mjs reels/<slug>` writes `reels/<slug>/renders/<outputName>.mp4`. Always render with `render.mjs`, never with a hand-written `--output`.

## What the user will ask, and which skill to load

| Request | Skill |
| --- | --- |
| "Edit this reel/short" (a trimmed clip), or change an existing reel in `reels/` | `edit-reel` |
| "Make reels from this lecture / full video" | `reels-from-long-video` (then `edit-reel` per reel) |
| Anything about the look: captions, emphasis, colours, scenes, SFX, "why does it…" | `amjad-style` (always load before creative decisions) |
| Image prompts, "the images are ready", replace an image | `broll-image-prompts` |

The general HyperFrames skills (`/hyperframes`, `/hyperframes-core`, `/hyperframes-cli`…) are installed globally; you rarely need them because `scripts/build.mjs` writes valid compositions. Load `/hyperframes-core` only when changing `lib/runtime.js`, `lib/reel.css` or the HTML the builder emits.

## How it works

```
video ──new-reel.mjs──▶ reels/<slug>/media/source.mp4 + transcript.json + reel.json (draft)
reel.json ──build.mjs──▶ reels/<slug>/index.html (HyperFrames composition) + IMAGE_PROMPTS.md
index.html ──render.mjs──▶ reels/<slug>/renders/<original video name>.mp4
```

- **`reels/<slug>/reel.json` is the only file you edit per reel.** Times in it are seconds of `media/source.mp4` (same clock as `transcript.json`). Format: `.claude/skills/amjad-style/references/reel-json.md`; full example: `docs/example-reel.json`.
- `index.html` is generated — never hand-edit it (it says so at the top). Studio canvas edits are overwritten by the next build.
- House style = `lib/theme.json` (values) + `lib/reel.css` (layout) + `lib/runtime.js` (motion, posterized 12 fps) + `lib/image-style.json` (b-roll prompt style). Changing these changes every reel on its next build.

## Folders

| Path | What |
| --- | --- |
| `reels/<slug>/` | one HyperFrames project per reel: `reel.json`, `transcript.json`, `media/`, `images/` (user's b-roll), `IMAGE_PROMPTS.md`, `renders/`, generated `index.html` + `assets/` |
| `sources/<name>/` | long-video transcripts (`transcript.txt` to read, `CANDIDATES.md` you write) |
| `scripts/` | `new-reel.mjs`, `transcribe-long.mjs`, `tighten.mjs`, `build.mjs`, `check.mjs`, `render.mjs`, `hf.mjs` (pinned HyperFrames CLI) |
| `lib/` | the style engine (theme, css, runtime, image style) |
| `brand/` | logo (white/brown SVG), fonts (Arsenica Bold/Regular, KA Typical Naskh) |
| `library/` | treated SFX (+ raw), textures (grunge, grit video), reference b-roll images, reference reel video, overlay example |
| `docs/` | style explainer transcript (Arabic), `style-frames/` reference stills (incl. `scientific-channel-frame.jpg`) (AE screenshots, example reel, toolkit output), `example-reel.json` |
| `reels/test-ashr/` | the reference reel rebuilt with this toolkit (source is the blurred finished reel). Safe to delete; keep `docs/example-reel.json`. |

## Commands (run from this folder)

```bash
node scripts/new-reel.mjs "<video>" --slug <slug> --channel general|scientific --series "<title>" [--in t --out t] [--transcript sources/<n>/transcript.json]
node scripts/transcribe-long.mjs "<long video>" --name <name>
node scripts/tighten.mjs reels/<slug> [--gap 0.45] [--punch 1.12]
node scripts/build.mjs reels/<slug>
node scripts/check.mjs reels/<slug>                        # filtered `hyperframes check`; must end with 0 error(s)
node scripts/hf.mjs snapshot reels/<slug> --at 1,5.5 --no-end --describe false
node scripts/hf.mjs preview reels/<slug> --background       # Studio URL for the user; stop with: node scripts/hf.mjs preview reels/<slug> --stop
node scripts/render.mjs reels/<slug>                       # final, named after the original video file
node scripts/render.mjs reels/<slug> --draft               # quick draft: "<name> (draft).mp4"
```

Environment: macOS, `ffmpeg`/`ffprobe` from Homebrew, Node 20 default + Node 24 via nvm (`scripts/lib/env.mjs` picks Node ≥ 22 for the HyperFrames CLI automatically). HyperFrames is pinned to `hyperframes@0.8.174` in `scripts/lib/env.mjs`; bump it deliberately (`npx hyperframes@latest upgrade --check` style), then rebuild + check the test reel.

## Known check findings (accepted, filtered by `scripts/check.mjs`)

- `nested_structure_needs_subcomposition`, `timeline_track_too_dense`, `composition_file_too_large` — the builder writes one self-contained `index.html` on purpose; these are Studio readability hints, renders are unaffected.
- `content_overlap` inside `#cap-N-pos` — the echo trail is stacked copies of the same words.
- `contrast_aa_failure` on the series label (`<b>` words) — white label with shadow over the light marble wall is the brand look.

Anything else `check.mjs` prints is real: fix it.

## Working rules

- Show the user progress in plain language; they care about the reel, not the code.
- Ask before rendering a final (`--quality delivery`); drafts (`--quality draft`) are fine to make for your own checks.
- Hadith/Quran text on screen must be exact — verify from a reliable source and tell the user to double-check religious text before publishing.
- Every time a reel has b-roll, end your message with where the images go: `reels/<slug>/images/<id>.png` as listed in `reels/<slug>/IMAGE_PROMPTS.md`.
- Never upload, publish or share the font files or the user's videos anywhere.

## Team feedback log (rules learned from review — keep following them)

- **Title box**: the cream square behind the series label is plain, no texture (`lib/reel.css` `.label-sq`).
- **Jump cuts**: no tiny cuts or zoom flicker. Shots ≥ 2 s, a cut removes ≥ 0.45 s, zoom alternates only across real cuts (`scripts/tighten.mjs`, warnings in `build.mjs`).
- **Tatweel**: one visible tatweel in most captions, like the reference reel — not a few per reel (`arabic-captions.md` §4, warnings in `build.mjs`).
- **One line per caption**: no two-line captions, the closing verse/question included — split into two captions instead.
- **Series label** may be a Quran phrase with tatweel when the user gives it (e.g. «ألهاكـم التَكاثُـر»).
- **B-roll images**: bright, warm, sunlit painterly look — never gothic, gloomy, night or cathedral-like (`lib/image-style.json`). **Modesty**: no woman who is not fully covered anywhere in an image, background included (prefer no women). Check every generated image for this and for alcohol, churches/crosses and readable text before using it; ask for a regenerate otherwise.

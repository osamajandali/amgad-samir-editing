# Amjad Samir reels — editing toolkit

This folder turns raw videos of Sheikh Amjad Samir (أمجد سمير) into vertical reels in one fixed house style, rendered with **HyperFrames** (HTML → video). The person using it is not necessarily technical: they drop a video, you do the editing, they generate the b-roll images you ask for and approve the result.

## First question: the title only (the channel comes from the video)

When the user drops a video to edit (a trimmed reel or a long lecture), **before running anything ask one question: the video's title** — and nothing else (never ask the channel). Ask it with the `AskUserQuestion` tool (the question window), not in chat text: question «إيه عنوان الفيديو؟ (اكتبه في خانة Other)», header `العنوان`, options `بدون عنوان` (→ no label) and `سأكتبه` (→ ask again in the window if they pick it without typing). The user types the real title in **Other**. Don't offer a title guessed from the file name or content.

The title is the series label at the top-left of every frame (`reel.json` `"series"`, `--series "…"`, e.g. «ربع المهلكات ٣»; it may carry a tatweel). `بدون عنوان` → leave `--series` out and the label stays hidden. For a long video, ask the title for every reel you cut from it (one question per reel, same window).

## Channel: read it from the video, don't ask

The channel shows in the video itself:

- **القناة العلمية**: a landscape frame with a book page on the left and, on the right, the Sheikh in a gold-framed card with the «الشيخ / أمجد سمير» pill, mic icon and dots burned in.
- **القناة العامة**: anything else (the Sheikh's face filling the frame).

`new-reel.mjs` detects it by matching the burned-in name pill against `library/scientific-pill.png` and prints `→ channel: … detected — name-pill match 0.99`. Look at a frame of the video yourself too; if what you see disagrees with the detection, pass `--channel general|scientific` to override. Tell the user in one line which channel you used.

The channel goes into `reel.json` as `"channel"`:

| Channel | `channel` | Look |
| --- | --- | --- |
| القناة العامة (general) | `"general"` | the house style as is: the Sheikh's face full screen |
| القناة العلمية (scientific) | `"scientific"` | the landscape source video **already has the design burned in** (book page on the left; on the right the Sheikh in a gold-framed card, the «الشيخ / أمجد سمير» pill with mic icon, dots). The reel is a full-height 9:16 crop of the right side (`framing.x` 0.802 from `lib/theme.json` → `channels.scientific`), no zoom punch-ins (the frame would jump), face captions inside the card. Nothing is drawn on top. Reference: `library/reference-video/scientific-reel.mp4`, still: `docs/style-frames/scientific-channel-frame.jpg`. If a video's card sits elsewhere, adjust `framing.x` in that reel's `reel.json` and check a snapshot. |

Values live in `lib/theme.json` → `channels` (`scientific.detect` holds the pill template, its spot and the match threshold). `new-reel.mjs` writes the channel and its crop into the draft.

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
| `reels/<slug>/` | one HyperFrames project per reel, local only (`reels/` is git-ignored; anyone with the toolkit makes their own): `reel.json`, `transcript.json`, `media/`, `images/` (user's b-roll), `IMAGE_PROMPTS.md`, `renders/`, generated `index.html` + `assets/` |
| `sources/<name>/` | long-video transcripts (`transcript.txt` to read, `CANDIDATES.md` you write) |
| `scripts/` | `new-reel.mjs`, `transcribe-long.mjs`, `tighten.mjs`, `build.mjs`, `check.mjs`, `render.mjs`, `hf.mjs` (pinned HyperFrames CLI) |
| `lib/` | the style engine (theme, css, runtime, image style) |
| `brand/` | logo (white/brown SVG), fonts (Arsenica Bold/Regular, KA Typical Naskh) |
| `library/` | treated SFX (+ raw), textures (grunge, grit video), reference b-roll images, reference reel video, overlay example, `scientific-pill.png` (channel detection template) |
| `docs/` | style explainer transcript (Arabic), `style-frames/` reference stills (incl. `scientific-channel-frame.jpg`) (AE screenshots, example reel, toolkit output), `example-reel.json` |

## Commands (run from this folder)

```bash
node scripts/new-reel.mjs "<video>" --slug <slug> [--channel general|scientific] [--series "<label>"] [--in t --out t] [--transcript sources/<n>/transcript.json]
node scripts/transcribe-long.mjs "<long video>" --name <name>
node scripts/tighten.mjs reels/<slug> [--gap 0.45] [--punch 1.12]
node scripts/build.mjs reels/<slug>
node scripts/check.mjs reels/<slug>                        # filtered `hyperframes check`; must end with 0 error(s)
node scripts/hf.mjs snapshot reels/<slug> --at 1,5.5 --no-end --describe false
node scripts/hf.mjs preview reels/<slug> --background       # Studio URL for the user; stop with: node scripts/hf.mjs preview reels/<slug> --stop
node scripts/render.mjs reels/<slug>                       # final, named after the original video file
node scripts/render.mjs reels/<slug> --draft               # quick draft: "<name> (draft).mp4"
```

Environment: macOS, `ffmpeg`/`ffprobe` from Homebrew, Node 20 default + Node 24 via nvm (`scripts/lib/env.mjs` picks Node ≥ 22 for the HyperFrames CLI automatically). **Windows also works**: Node 22+ from the installer (`winget install OpenJS.NodeJS.LTS`), ffmpeg via `winget install Gyan.FFmpeg`, transcription via a prebuilt `whisper-cli.exe` (whisper.cpp releases) on PATH or in `HYPERFRAMES_WHISPER_PATH` (it can't open non-ASCII paths, so `env.mjs` `transcribe()` runs it in an ASCII temp folder and copies `transcript.json` back). `env.mjs` runs npx through `node npx-cli.js` on Windows (spawnSync can't start `npx.cmd`). HyperFrames is pinned to `hyperframes@0.8.174` in `scripts/lib/env.mjs`; bump it deliberately (`npx hyperframes@latest upgrade --check` style), then rebuild + check the test reel.

## Known check findings (accepted, filtered by `scripts/check.mjs`)

- `nested_structure_needs_subcomposition`, `timeline_track_too_dense`, `composition_file_too_large` — the builder writes one self-contained `index.html` on purpose; these are Studio readability hints, renders are unaffected.
- `content_overlap` inside `#cap-N-pos` — the echo trail is stacked copies of the same words.
- `contrast_aa_failure` on the series label (`<b>` words) — white label with shadow over the light marble wall is the brand look.

Anything else `check.mjs` prints is real: fix it.

## Working rules

- Show the user progress in plain language; they care about the reel, not the code.
- When a reel's draft is ready (built, `check.mjs` clean, snapshots look right), **open the HyperFrames preview** (`node scripts/hf.mjs preview reels/<slug> --background`) so people can review it — open the printed URL in the Browser pane when the app has one and give the user the link. Keep it running through the review rounds. **When you finish** (final rendered, or the user stops work on the reel), **close it**: `node scripts/hf.mjs preview reels/<slug> --stop`, and close the browser tab you opened.
- Ask before rendering a final (`--quality delivery`); drafts (`--quality draft`) are fine to make for your own checks.
- Hadith/Quran text on screen must be exact — verify from a reliable source and tell the user to double-check religious text before publishing.
- Every time a reel has b-roll, end your message with where the images go: `reels/<slug>/images/<id>.png` as listed in `reels/<slug>/IMAGE_PROMPTS.md`.
- The brand fonts (`brand/fonts/`) are committed to this private repo so the toolkit works on any machine. Never upload, publish or share them, or the user's videos, anywhere else. Videos (sources, `library/reference-video/`) never go into git.

## Team feedback log (rules learned from review — keep following them)

- **Title box**: the cream square behind the series label is plain, no texture (`lib/reel.css` `.label-sq`).
- **No text over text**: a caption never fades out over the next one — when the next caption starts before the fade would finish, the builder hard-cuts instead (`build.mjs`, `theme.chunkOut`). Don't work around it with manual `end` times.
- **Jump cuts**: no tiny cuts or zoom flicker. Shots ≥ 2 s, a cut removes ≥ 0.45 s, zoom alternates only across real cuts (`scripts/tighten.mjs`, warnings in `build.mjs`).
- **Tatweel**: one visible tatweel in most captions, like the reference reel — not a few per reel (`arabic-captions.md` §4, warnings in `build.mjs`).
- **One line per caption**: no two-line captions, the closing verse/question included — split into two captions instead.
- **Series label** may be a Quran phrase with tatweel when the user gives it (e.g. «ألهاكـم التَكاثُـر»).
- **B-roll images**: bright, warm, sunlit painterly look — never gothic, gloomy, night or cathedral-like (`lib/image-style.json`). **Modesty**: no woman who is not fully covered anywhere in an image, background included (prefer no women). Check every generated image for this and for alcohol, churches/crosses and readable text before using it; ask for a regenerate otherwise.

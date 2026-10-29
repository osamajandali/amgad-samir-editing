---
name: edit-reel
description: Edit one Sheikh Amjad Samir reel in the house style from a video file — transcribe, tighten with jump cuts, write the Arabic captions, choose b-roll/paper/card moments, write the image-prompts file, preview, and render. Use when the user gives an already-trimmed reel/short (or a range of a longer video) and asks to edit it, make it a reel, "اعمل الريل ده", or asks to change something in an existing reel under reels/.
---

# Edit a reel

You are the editor. The user gives footage; you deliver a reel that looks like `library/reference-video/example-reel.mp4`. Load **`amjad-style`** first (its references hold every rule and value). Work through `reel.json` only — `scripts/build.mjs` writes the HyperFrames composition.

Run everything from the project root. All commands work on the user's default Node; the HyperFrames CLI is called through `node scripts/hf.mjs …`, which borrows Node ≥ 22 from nvm automatically.

## 0. Existing reel?

If the user names a reel that already exists in `reels/`, skip to the step their request touches (edit `reel.json` → rebuild → check → snapshot). Don't re-create it.

## 1. Ask the title, then create the reel (the channel comes from the video)

**Before running anything, ask the title — the only question.** Use the question window exactly as in the project CLAUDE.md → "First question": one `AskUserQuestion` question (العنوان: typed in Other, or `بدون عنوان` → no `--series`). Never ask the channel. The channel is in the footage: the scientific layout (book page left, the Sheikh in a gold-framed card with the «الشيخ / أمجد سمير» pill on the right) means القناة العلمية, anything else القناة العامة. `new-reel.mjs` detects it and prints the result; glance at a frame yourself and pass `--channel` only to override a wrong detection. Tell the user which channel you used.

```bash
node scripts/new-reel.mjs "<video path>" --slug <short-latin-slug> [--series "<label>"]
# a range of a longer video:
node scripts/new-reel.mjs "<video>" --slug <slug> --in 12:30.5 --out 13:41 [--transcript sources/<name>/transcript.json]
```

- `--series` is the **title** the user gave (top-left label, e.g. «ربع المهلكات ٣»); it may carry a tatweel. If they chose `بدون عنوان`, leave it out and the label stays hidden.
- Scientific channel: the source already contains the framed card, name pill and dots — the draft's `framing` crops onto them. Check the first snapshot: the card should sit centred with its gold border fully visible; nudge `framing.x` if not. Don't add zoom punch-ins (`tighten.mjs` skips them for this channel).
- It also records `outputName` = the video's file name, so the final render matches the original file (see step 8).
- This normalises the video to `media/source.mp4` (30 fps, −14 LUFS), runs Whisper large-v3 in Arabic (~1–2 min per minute of audio; first run downloads the model), drafts `reel.json`, and builds once.
- The slug must be latin-safe (`ashr-amal-afdal`), the title can be Arabic.

## 2. Watch before you edit

Look at the footage before deciding anything: `node scripts/hf.mjs snapshot reels/<slug> --frames 8 --describe false` and read `transcript.json` / the draft captions. Note where the sheikh is in the frame (for a landscape source set `framing.x`/`y` so his face is centred with headroom; check the logo/label don't cover his head). On the **scientific** channel the face is cropped into the framed card (896×1096 inside the border), so set `framing.y` (usually 0.35–0.45) so his head sits in the upper half of the card with a little headroom and the captions (y 1300) fall on his chest, like `docs/style-frames/scientific-channel-frame.jpg` and how the speech is structured.

## 3. Tighten (jump cuts)

`node scripts/tighten.mjs reels/<slug> [--gap 0.45] [--punch 1.12]` removes real pauses and alternates a punch-in on every other cut. It only cuts a pause when ≥ 0.45 s goes (`--min-cut`), never leaves a shot shorter than 2 s (`--min-shot`), and never cuts a pause in which Whisper places the start of a word.

Then refine `segments` by hand for false starts, repeated words («مما قيل مما قيل»), coughs, long hesitations — snap each cut to the quietest point (a −45 dB dip or lower) near the word boundary. **Editing rules (team feedback — tiny cuts and zoom flicker look broken):**

- Every shot ≥ 2 s; a cut must remove ≥ 0.45 s. A short pause is not worth a jump. `build.mjs` warns on both.
- Zoom alternates 1 ↔ 1.1 only across real cuts; never two zoom changes within ~3 s, especially near the end of the reel.
- A cut hidden under a b-roll/paper scene doesn't need a zoom change.
- An already tightly-edited reel: skip tighten, or `--punch 1`. Target length: whatever the thought needs, usually 30–75 s.

## 4. Captions

Rewrite every caption following `amjad-style/references/arabic-captions.md`: meaning-based 2–4-word chunks with exact word `times` from `transcript.json`, corrected spelling, Quran/hadith verified, emphasis on 1 in 2–4 captions, **a tatweel in most captions** (the build warns if not), the `^` keep-word trick where he repeats a key word, one line per caption (no `/` breaks, the ending included). Captions are what the viewer reads — this is the most important step; take the time.

## 5. Scenes, b-roll and SFX

Choose 1–2 moments (`amjad-style/references/scene-choices.md`) and add them to `scenes`. For `images` scenes, write one prompt per image following the **`broll-image-prompts`** skill (it owns the prompt rules). Add manual SFX: a `clock` on a key word that opens a b-roll moment, `hit` on 1–3 key phrases (always the final key word), nothing else — shutter/typewriter/marker are automatic.

## 6. Build, check, look

```bash
node scripts/build.mjs reels/<slug>      # prints warnings: fix every one (missing images are expected until the user generates them)
node scripts/check.mjs reels/<slug>      # must end with 0 error(s); see CLAUDE.md → Known check findings
node scripts/hf.mjs snapshot reels/<slug> --at <times> --no-end --describe false
```

Snapshot at: the first caption, every scene start + 0.4 s, every keep-word caption, the card after the highlight, the last caption. Read the contact sheet and compare with `docs/style-frames/` — caption level, size, shadow, echo, texture, logo/label. Fix and rebuild until it matches. To compare the motion with the reference side by side: `--against library/reference-video/example-reel.mp4` (only meaningful for structure, the content differs).

## 7. Hand the user the image prompts

If the reel has b-roll, `reels/<slug>/IMAGE_PROMPTS.md` lists every image with its exact file name. Tell the user, in one short message:

- the file: `reels/<slug>/IMAGE_PROMPTS.md` (they generate each image from the prompt, 9:16),
- **where to put them: `reels/<slug>/images/`, named exactly as listed** (`b01.png`, `b02.png`… — png/jpg/webp all fine),
- then say "the images are ready" and you will rebuild.

Until then the reel shows labelled placeholders, so they can already review timing in the preview. When they say the images are in: rebuild (the build output's `missingImages` must be 0), snapshot each image moment, and check the picture works with the caption on it (caption over a busy/bright area → nudge that scene's text with caption `y`, or ask for a regenerate with "calmer lower-middle area").

## 8. Open the preview for review, then render

**As soon as the draft passes the checks in step 6, open the HyperFrames preview so the user (and whoever reviews with them) can watch it** — don't wait for the images or for them to ask:

```bash
node scripts/hf.mjs preview reels/<slug> --background     # opens Studio; prints the URL (with #project/<slug>)
```

Open that URL in the Browser pane when the app has one, and always give the user the link too. Leave it running while they review: rebuilds after their notes and after the images come in show up in the same preview, so you don't restart it per change.

The user can scrub and tweak in Studio, but **edits made in Studio's canvas are overwritten by the next build** — tell them to ask you for changes instead (or to make the change, then tell you, so you port it into `reel.json`). Render only after they approve:

```bash
node scripts/render.mjs reels/<slug>            # → reels/<slug>/renders/<original video name>.mp4
```

The final file is named after the original video file (`reel.json` `outputName`), so the user can match it to their footage — never pass your own `--output`. Drafts for your own checks: `node scripts/render.mjs reels/<slug> --draft` (`<name> (draft).mp4`). (~1 s of render per second of reel on this Mac.) Give the user the render path.

**When you finish, close the preview**: `node scripts/hf.mjs preview reels/<slug> --stop` (and close its Browser pane tab if you opened one). "Finished" = the final is rendered, or the user ends the work on this reel for now. Don't leave previews running between reels; when cutting several reels from one lecture, stop each reel's preview before opening the next one.

## Changing things later

Map the request to `reel.json` and rebuild — e.g. "caption X is late" → its `times`; "the image comes too early" → that image's `at`; "remove the paper part" → delete the scene; "make captions bigger in this reel" → `"theme": {"caption": {"size": 76, "emSize": 82}}`; "this should go back to his face sooner" → scene `to`. A request that changes the house style for every future reel → edit `lib/theme.json` / `lib/reel.css` / `lib/runtime.js` and say that it affects all reels on their next build.

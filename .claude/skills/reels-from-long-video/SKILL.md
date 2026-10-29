---
name: reels-from-long-video
description: Turn a full lecture/lesson/podcast of Sheikh Amjad Samir into several reels — transcribe the whole video once, find the strongest self-contained 30–90 s moments, propose them to the user, then cut each approved one into its own reel and edit it in the house style. Use when the user gives a long video (more than ~2 minutes) and asks for reels/shorts/clips from it ("طلع منه ريلز", "cut this into reels").
---

# Reels from a long video

## 0. The channel comes from the video

Don't ask. Look at a frame: the scientific layout (book page left, framed card with the «الشيخ / أمجد سمير» pill right) is القناة العلمية, anything else القناة العامة. `new-reel.mjs` detects it for every reel cut below (see the project CLAUDE.md → "Channel"); tell the user which one you used.

## 1. Transcribe once

```bash
node scripts/transcribe-long.mjs "<video path>" --name <latin-name>
```

Writes `sources/<name>/transcript.txt` (readable lines with `[mm:ss.s → mm:ss.s]`), `transcript.json` (word timings) and `source.json`. The video itself is not copied. Whisper large-v3 runs at roughly 0.5–1× real time on this Mac — for a 1-hour lecture run it in the background and tell the user it is working. Use `--model medium` only if the user wants speed over accuracy.

## 2. Find the reels

Read `transcript.txt` end to end (in chunks for long files). A good reel moment:

- **Stands alone**: understandable with no context from before; no dangling «زي ما قلنا» / «النقطة التانية».
- **Has a hook in the first sentence** (a question, a striking claim, a story opening, a direct "you") and **ends on a landing** (conclusion, question to the viewer, du'a, punchline). Prefer ending on a strong final word you can emphasise.
- **30–90 s** of speech after tightening (60 s sweet spot). One idea per reel.
- Has at least one concrete moment that can carry a b-roll, paper or hadith-card scene.
- Avoid moments that depend on a slide/whiteboard, a Q&A voice the mic didn't catch, or sensitive rulings the sheikh qualifies later in the lecture (if the qualification is later, include it or skip the moment).

Write `sources/<name>/CANDIDATES.md`: for each candidate — a working Arabic title, `in`/`out` times (start a breath before the first word, end after the last), length, the hook line and the closing line quoted, why it works, and the scene idea. Rank them. Present the list to the user and **let them choose** which to make, then **ask the title for each chosen reel** in the question window — one separate `AskUserQuestion` question per reel (up to 4 per call), e.g. «إيه عنوان ريل ١: <working title>؟», typed in Other, with `بدون عنوان` as an option — before cutting anything. Your working titles are for the candidates list only, not answers. This is the only question; never ask the channel.

## 3. Make each chosen reel

For each approved candidate:

```bash
node scripts/new-reel.mjs "<original video>" --slug <slug> [--series "<title>"] --in <in> --out <out> --transcript sources/<name>/transcript.json
```

The final renders are named after the long video's file: the first reel gets `<name>.mp4`, the next ones `<name> - 2.mp4`, `<name> - 3.mp4`… (`outputName` in each `reel.json`; rename it there if the user wants another name).

`--transcript` reuses the long transcript (fast). If the timings look off at the edges, drop the flag to re-transcribe just that clip. Then follow the **`edit-reel`** skill from step 2 for each reel. Do them one at a time and show each to the user in its HyperFrames preview (`edit-reel` step 8), stopping that reel's preview before opening the next one; produce all image-prompt files and tell the user where every image goes (`reels/<slug>/images/`, one folder per reel).

Keep `sources/<name>/CANDIDATES.md` updated with which candidates became which reel slug.

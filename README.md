# Amjad Samir Reels — ستايل مونتاج الشيخ أمجد

A toolkit that edits Sheikh Amjad Samir's videos into reels in the agreed style (paper look, Arsenica captions word by word, b-roll with match cuts, hadith card with highlight, posterized motion, minimal SFX). You talk to Claude; Claude does the edit.

## Start

1. Open this folder in Claude Code (desktop app → open folder, or `cd amjad-reels && claude`).
2. Ask, for example:
   - «اعمل ريل من الفيديو ده: ~/Desktop/clip.mp4 — السلسلة: عشر ذي الحجة»
   - "Make reels from this full lecture: ~/Desktop/lesson-03.mp4"
   - "In reel ashr-amal, make the second image come in later and emphasise الصادق"
3. If the reel has b-roll, Claude writes **`reels/<slug>/IMAGE_PROMPTS.md`**. Generate each image (9:16) and save it in **`reels/<slug>/images/`** with the exact name listed (`b01.png`, `b02.png` …). Then tell Claude "the images are ready".
4. Claude opens a preview (HyperFrames Studio in the browser). When you approve, it renders `reels/<slug>/renders/<slug>.mp4`.

## Needs

macOS with `ffmpeg` (Homebrew) and Node.js 22+ available through nvm (Node 24 is installed). The first transcription downloads the Whisper large-v3 model (~3 GB) once.

## Notes

- The Arsenica font files are **trial** versions — check the license before publishing commercially.
- Always double-check Quran/hadith text on screen before posting.
- `reels/` is git-ignored: each reel is a local project you make from a video with `scripts/new-reel.mjs`. A full example `reel.json` is in `docs/example-reel.json`.

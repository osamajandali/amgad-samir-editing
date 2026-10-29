---
name: amjad-style
description: The house editing style for Sheikh Amjad Samir reels — paper/brown look, Arsenica word-by-word captions, echo text on b-roll, match-motion image cuts, hadith card with marker highlight, posterized 12fps motion, restrained SFX. Load it before making ANY creative decision on a reel (caption wording, emphasis, where b-roll goes, which scene type, SFX), and whenever the user asks why something looks the way it does or wants to change the look.
---

# Amjad Samir reel style

This style was defined by the team's editor in a recorded walkthrough (`docs/style-explainer-transcript-ar.txt`, Egyptian Arabic) and one finished reference reel (`library/reference-video/example-reel.mp4`). The toolkit reproduces it in HyperFrames. **Do not invent a new look** — every reel should feel like the reference. When unsure, look at the frames in `docs/style-frames/`.

## The idea in one paragraph

Mostly the sheikh's face, talking, with minimal 3–4-word captions that rise in word by word in sync with his voice. One or two short "moments" per reel break away from the face: a run of painted b-roll images (match-cut to each other with a short blurred glide), a plain paper-brown text scene for a punchline, or a cream card that shows a hadith with a marker highlight under the key phrase. Everything that is not the sheikh's face carries the paper texture. All motion is posterized to 12 fps so the whole reel has one consistent, slightly hand-made rhythm. Sound design is minimal and sits *under* his voice.

The editor's own target: *at least one or two animated scenes per reel, the rest is the sheikh's face* — quality stays high but a reel is ~3–4 hours of human work, so don't over-produce. More scenes is not better.

## Two channels

The same style serves two channels; the video itself shows which one (see the project CLAUDE.md → "Channel"). **القناة العامة** (`"channel": "general"`) is everything described here. **القناة العلمية** (`"channel": "scientific"`) changes only the face shots: its source video already has the design burned in (the Sheikh in a gold-framed card, «الشيخ / أمجد سمير» pill + mic, dots), so the reel is just a 9:16 crop of that part of the frame — no punch-in zooms, face captions inside the card (`library/reference-video/scientific-reel.mp4`, `docs/style-frames/scientific-channel-frame.jpg`). Captions, scenes, b-roll, SFX, label and logo are identical.

## Read next (by task)

| Task | Read |
| --- | --- |
| Every exact value (sizes, colours, shadow, echo, timings, safe zone, SFX levels) and what each AE effect maps to | `references/style-spec.md` |
| Writing / fixing the Arabic caption text (chunking, spelling, tatweel, emphasis, the fixed-word trick) | `references/arabic-captions.md` |
| The `reel.json` format (captions markup, scenes, sfx, theme overrides) | `references/reel-json.md` |
| Picking where b-roll / paper / card scenes go | `references/scene-choices.md` |

## Non-negotiables

1. **Captions: 3–4 words max**, never fill the screen. Words appear exactly when spoken (word-level times from the transcript).
2. **One text level per section.** Captions on the face sit at one height (y≈1225); text inside b-roll/paper scenes sits at another (y≈1060). Never jump the text up/down between consecutive captions — it scatters the viewer's eye.
3. **Everything not the face gets the paper texture** (grunge "darken" + grit "screen"). The builder does this automatically for scenes.
4. **Posterize Time 12** on every animation — the runtime does this automatically; never add smooth 30/60fps motion by hand.
5. **Brand palette only**: brown `#74624E`, cream `#DBCDBD`, gray `#AAAAAA`, black. Emphasis words use a lightened brand tone (`#E6D5BE`) because the dark brown disappears on the background.
6. **Logo top-right and series label top-left on every frame**, inside the Instagram/TikTok safe zone. Nothing important outside the safe zone.
7. **Tatweel in most captions** (one stretched word per caption, like the reference) and **no tiny jump cuts** (shots ≥ 2 s, zoom never flickers). Both are checked by `build.mjs`.
8. **SFX never cover the voice** — every effect is pre-filtered (high-shelf cut) and quiet; the hit is −9 dB.
9. **Religious content rules**: never show a prophet, angel or named companion in images; no AI-written Arabic/sacred text inside images; ﷺ after the Prophet's name in on-screen text; hadith text must be quoted exactly from a reliable source — never paraphrase a hadith on the card.

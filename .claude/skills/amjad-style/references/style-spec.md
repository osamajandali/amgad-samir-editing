# Style spec — every value, and where it lives

Source of each rule: the editor's walkthrough (`docs/style-explainer-transcript-ar.txt`, timestamps there are approximate) and the After Effects screenshots in `docs/style-frames/ae-*.jpg`. Values live in `lib/theme.json` (global) and can be overridden per reel with `"theme": {…}` in `reel.json`. Change `lib/theme.json` only when the user wants the house style itself changed.

Canvas: **1080×1920, 30 fps** output. Motion posterized to **12 fps** (`posterizeFps`).

## Frame furniture

| Element | Spec | theme key |
| --- | --- | --- |
| Logo (أمجد سمير, square Kufi) | white, `brand/logo-white.svg`, 140 px wide, top 160 px, 90 px from the right, small drop shadow, static all reel | `topBar.logo*` |
| Series label (e.g. «عشر ذي الحجة», «المحاسبة ٢») | Arsenica Bold 46 px, white, drop shadow, left edge at 80 px, top 186 px. A small **plain** cream square (no texture — team rule) sits behind its first letters. Intro: a white bar wipes in left→right (0–0.7 s), then the words rise in. | `topBar.label*`, reel `series` |
| Safe zone | top 150, bottom 420, left 60, right 130 px — matches the Instagram/TikTok UI (one zone for both; the editor treats them as the same). Toggle the `showGuides` variable in Studio to see it. | `safeZone` |

Reference: `docs/style-frames/example-topbar-intro.png`, `ae-safe-zone-and-captions.jpg`.

## Captions on the face (the default)

- Font **Arsenica Arabic Antiqua Bold** (`brand/fonts/arsenica-bold.ttf`) — the editor picked Bold over Regular. **70 px**, white.
- Emphasised word: separate size **76 px** and colour `#E6D5BE` (lightened brand brown).
- **Drop shadow** (AE Drop Shadow): opacity 40 %, distance 15, softness 30, direction 135° → CSS `drop-shadow(10.6px 10.6px 15px rgba(0,0,0,.4))`.
- **Animation** = Presetify "Word Up" (the preset is named "Word Down" but moves up): each word rises ~46 px and fades in over 0.33 s, `power3.out`, posterized 12 fps, starting at the moment the word is spoken. Tune so a word is fully up *while* it is being said, and the last word is fully up before the next caption starts.
- **Caption out**: the previous caption fades out (opacity 100→0 over ~6 frames, slight upward drift) as the next one starts — the editor's "makes it look professional" trick. At a picture cut (face ↔ b-roll, image ↔ image) it hard-cuts instead.
- Vertical position: centre at **y = 1225** (just under the beard / over the mic). Two-line captions are allowed only rarely (e.g. the final question).
- **No echo on the face.**

## Text inside b-roll & paper scenes

- Same word-by-word rise, plus **Echo** (AE: echo time −0.005 s, 50 echoes, decay 0.70–0.84, operator Add) → we draw 5 trailing copies 0.07 s apart, decaying opacity. Echo is used *only* with b-roll / paper scenes.
- AE Echo shifts the text colour (it went yellow); the editor fixed that with a **Fill** effect on top. Our echo copies are the same colour, so no fix is needed — but never tint captions yellow.
- Level: centre **y = 1060** for the whole scene (match-cut the text with the pictures — same level for every caption in the scene).
- On **images**: Arsenica Bold 72 px. On **paper**: **KA Typical Naskh** (`ka-typical-naskh.ttf`, the "secondary" font used for variety) at 96 px, emphasis 106 px.
- On paper, each word is its own layer (AE "Text Explode", RTL on) so words land one by one — the builder already animates per word.

## B-roll images

- Full-bleed 9:16 painted images (see `library/reference-images/`). Usually 2–4 images in a row, each 1–2.5 s, changing on the beat of the sentence.
- **Match motion** between pictures (the "M – Slide" presets): hard cut + a short glide — outgoing picture slides ~7 % and blurs over 0.12 s, incoming picture arrives from ~7 % offset, scale 1.06→1, blur 10→0 px over 0.25 s, posterized. Default direction left (RTL reading feel); `"motion": "up"` etc. per scene or image.
- Shutter SFX (first ~0.3 s only) on every image entrance (automatic).
- Texture on top: grunge (Darken, lighter variant at 55 %) + grit video (Screen, 50 %).
- A soft dark band (feathered ±330 px, 42 % at the text level, `textures.brollScrim`) sits behind the b-roll captions so white and cream words stay readable on the bright, sandy house images.

## Paper text scene ("الورقي")

- Solid brand brown `#74624E` + grunge texture in **Darken** at full strength + grit video **Screen 50 %** (+ the editor also had a halftone overlay; grit covers it).
- Use for a punchline sentence where the viewer must focus on the words (e.g. «لتبين الصادق من الكاذب»). Typewriter click (low-passed, muffled "outside the room" sound) on each word (automatic).

## Hadith / quote card

- Rounded rectangle **932×566, radius 30** (editor: 30–50 looks right, 0 is too sharp), centred, cream with paper grain, soft drop shadow; it grows from a small 130×76 rect over 0.5 s.
- Text: KA Typical Naskh 54 px, white with a dark soft shadow, lines rising in one after another. First line «قال ﷺ :».
- **Marker highlight** under the key phrase: brand brown at 85 % opacity, placed **under** the text (blend modes on top didn't work — under the text is cleaner), wipes in right→left over ~1 s (≈30 frames) with a fast-start / slow-finish ease (AE: easy-ease with the speed graph pulled to the start). Marker SFX stretched to the wipe length (automatic).
- On a brown paper background.

## Fixed-word trick (keep word)

When the sheikh repeats or refers back to the same word across consecutive captions (e.g. «لثواب الجهاد» → «وعظيم أجر الجهاد»), keep that word pinned in place and change only the words before it. Mark it with `^` in the next caption. Reference: `docs/style-frames/example-emphasis-and-keep-word.png`.

## Footage

- Talking head, 9:16. From a landscape source the builder crops the centre (`framing.x/y`); jump cuts alternate a punch-in (`zoom` ≈ 1.1) so cuts don't look like glitches. Only real cuts: every shot ≥ 2 s and every cut removes ≥ 0.45 s — many tiny cuts with zoom flip-flops look broken (team feedback).
- Voice stays dominant; source is loudness-normalised to −14 LUFS when the reel is created.

## Sound design (minimal)

| SFX | When | Level / treatment | file |
| --- | --- | --- | --- |
| shutter (first part only) | each b-roll image entrance | 0.55, high-shelf cut | `library/sfx/shutter.wav` |
| clock ticker | a key word at the start of a b-roll moment (e.g. «لهذا الأمر») | 0.5 | `clock.wav` |
| typewriter | each word of a paper scene | 0.6, low-pass ~2.1 kHz (muffled) | `typewriter.wav` |
| hit | 1–3 times per reel: the key phrase (e.g. «الجهاد في سبيل الله») and the final word | −9 dB (0.355) | `hit.wav` |
| marker | the card highlight, stretched to the wipe | 0.7 | `marker.wav` |

All SFX were pre-processed into `library/sfx/` (raw originals in `library/sfx/raw/`) with a high-shelf cut — the "second audio track" the editor uses to keep effects away from the voice. Don't stack many SFX at one moment (the editor removed a typewriter because four together sounded bad).

## What is NOT part of the style

Zooming text, neon/glow, emoji, stock-video b-roll with modern people, coloured caption boxes, karaoke word highlight, fast flashy transitions, music beds (none in the reference). Don't add them unless the user asks.

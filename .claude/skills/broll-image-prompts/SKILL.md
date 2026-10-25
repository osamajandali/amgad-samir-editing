---
name: broll-image-prompts
description: Write the AI image-generation prompts for a reel's b-roll in the house painted style, keep IMAGE_PROMPTS.md in sync, and tell the user exactly where to save the generated files. Use whenever a reel gets an images scene, when the user asks for (new / different / better) prompts or images, or when they say the images are ready.
---

# B-roll image prompts

The user generates the images themselves (Gemini, Midjourney, GPT Image, Flux…). Your job: the right idea for each moment, a prompt that reproduces the house look, and a clear file name + folder.

## Where prompts live

Prompts are written into `reel.json` (`scenes[].images[].prompt`, plus a short `note` = the idea). `scripts/build.mjs` generates **`reels/<slug>/IMAGE_PROMPTS.md`** from them on every build — the user-facing file, with the exact file name, on-screen time, the words said meanwhile, the full prompt (house style appended from `lib/image-style.json`), the negative prompt and a ✅/⏳ status. Never edit IMAGE_PROMPTS.md by hand.

## The house look (see `library/reference-images/`)

Warm, **bright**, painterly oil-painting illustration: sunlit desert plains, riders and caravans, mud-brick villages, mosques, domes and arches, palm trees — or, for modern topics, contemporary scenes painted the same way. Daylight or golden hour, soft shadows, sand/cream/soft-brown palette that sits with the brand brown `#74624E` and cream `#DBCDBD`. **Not gothic or gloomy** — the team rejected dark, stormy, night and cathedral-looking images. Vertical 9:16, subject in the upper two-thirds, calm lower-middle where the caption sits. The style suffix and negative prompt come from `lib/image-style.json` and are appended automatically — your `prompt` describes **only the subject, action, setting, light and camera**, and its light words must be bright ones ("sunny afternoon", "soft morning light"), never "night", "dark sky", "dramatic shadows".

## Writing each prompt

1. Read what is said while the image is on screen (IMAGE_PROMPTS.md shows it). One image = one concrete visual for that phrase. Literal is better than symbolic, but stay respectful.
2. 1–3 sentences: subject + action, setting, time of day/light, camera (wide / low angle / close on hands…). Example: «A lone traveller in a loose white thobe, seen from behind, walking a winding desert path toward a distant walled town with a mosque dome, warm late-afternoon sun, wide shot.»
3. Consecutive images in a scene = one sequence (same light/era/palette). Vary the shot size (wide → medium → close) like an editor would.
4. **Hard rules** (also in the negative prompt):
   - **Modesty**: prefer images with no women. If a woman appears anywhere — even a small figure in the background or a crowd — she is fully covered (hijab, loose full-length clothing). Men in loose, decent clothing. When the scene has people, say so in the prompt ("a man in a loose white thobe", "modestly dressed crowd").
   - No prophets, angels or named companions — anonymous figures from behind, silhouettes, veiled faces, hands, objects, landscapes.
   - **No text, letters or calligraphy anywhere** (plain-cloth banners, blank phone screens).
   - No alcohol/wine glasses, no churches, cathedrals, spires or crosses, no night/gothic mood, no gore. Modern objects only when the speech is about modern life.
   - A reel-level `imageStyle` override in `reel.json` must keep the modesty and anti-gothic parts of the house negative.
5. Ids: `b01`, `b02`… unique within the reel, in order of appearance. A short video clip can replace any image: same name, `.mp4`.

## Telling the user

After building, tell them in plain words:

> I wrote N image prompts in `reels/<slug>/IMAGE_PROMPTS.md`. Generate each one in 9:16 and save it into `reels/<slug>/images/` with the exact name shown (b01.png, b02.png…). Then tell me "the images are ready".

When they say they are ready: rebuild (`missingImages` must be 0, otherwise list which names are missing or misnamed — check `ls reels/<slug>/images/` for near-misses like `b1.png` or `B01.PNG` and rename after confirming), snapshot every image moment, and judge each picture against the words and the caption legibility. **Inspect every image yourself (montage them) for the hard rules before building** — alcohol, church architecture, gothic/dark mood, and any woman who is not fully covered, including small background figures. If one fails or doesn't fit the words, say which and why, rewrite only that prompt, rebuild, and ask for that one image again.

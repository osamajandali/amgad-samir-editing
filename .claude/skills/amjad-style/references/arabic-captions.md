# Writing the Arabic captions

The draft `reel.json` comes from Whisper large-v3 with mechanical 3–4-word chunks. **Always rewrite them by meaning** before showing the user anything. Keep the per-word `times` from `transcript.json` (look them up there when you merge/split chunks).

## 1. Fidelity

- Caption **what the sheikh actually says**, in his words and dialect (Egyptian words stay: «إيه»، «كده»، «عشان»، «يبقى»). Don't "correct" dialect into MSA and don't summarise.
- Fix Whisper's spelling: hamzas (أ إ آ ؤ ئ), ة vs ه, ى vs ي, «فانت» → «فأنت», «ايه» → «إيه», «الى» → «إلى», tanween on «حقًا». Whisper sometimes mishears a word or drops one: listen to the source around that time (`ffmpeg -ss <t> -t 3 -i media/source.mp4 /tmp/x.wav` then ask the user if still unsure) rather than guessing.
- **Quran**: if he recites a verse, use the exact Uthmani/standard text from a reliable mushaf source, in ﴿ ﴾, and tell the user to double-check it. Never caption a verse from Whisper's output alone.
- **Hadith**: same — exact text from a reliable source (Sunnah.com / the book he cites). Hadith usually goes on a **card scene**, not in captions.
- «صلى الله عليه وسلم» when spoken → in captions you may write «ﷺ» as its own short caption word or keep the full phrase if it falls on its own beat. «سبحانه وتعالى» is a good emphasis candidate.
- Drop pure fillers only when the jump cut removes them too (e.g. a repeated «يعني يعني»). Otherwise the caption must match the audio.

## 2. Chunking (3–4 words, by meaning)

- Max **4** words, usually 2–3; a single strong word alone is fine («لتبين»).
- Keep units together: preposition + its noun («في سبيل الله»), إضافة («ثواب الجهاد»), negation + verb, «أن/لو» + what follows.
- **Never end a caption on a weak word**: و، في، من، على، إلى، أن، لو، ما، لا، الذي، اللي، ده، دي، يعني … push it to the next caption.
- Break where he pauses or where the meaning turns. One caption should never straddle a picture cut — split it at the scene/image boundary.
- `t` = time of the first word, `end` = end of the last word + ~0.25 s (the builder holds a caption until the next one if the gap is < 0.6 s).

## 3. Emphasis `*word*`

- About **one emphasised word every 2–4 captions** — key concepts and contrasts: «*الجهاد*», «الصادق من *الكاذب*», «*العشر*», «*سبحانه* *وتعالى*». Never two emphasised captions in a row unless it is one phrase.
- Emphasis = brand cream colour + 76 px. Pair 1–3 of the strongest ones per reel with a `hit` SFX.

## 4. Tatweel (الكشيدة) — required, in most captions

The reference reel stretches a word in almost every caption («لهذا الأمـر»، «أمـر الجهـاد»، «لـه سبيـل»، «وكـذا وكـذا»، «لثـواب الجهـاد»، «الـرب»، «الـذي»، «العشـرة»). A reel without visible tatweel does not look like the style — the team flagged this.

- **Use one in most captions**: every caption of 2+ words gets **one** tatweel (two at most), usually on the key or last word. Single-word captions may have one too. `build.mjs` warns when fewer than 60 % of multi-word captions have one — fix it before showing the user.
- Type **one** «ـ» per word; the builder widens it (`theme.tatweelRepeat`, default 4) because the Arsenica/Naskh tatweel glyph is very narrow. Never type long runs.
- Place it **between the word's last letter and the one before** (القيامـة، الجهـاد، الأمـر، الـرب، مفهومـة، التواصـل). If the letter before the last can't connect forward (ا أ إ آ د ذ ر ز و ؤ ة ء ى), move it one joint earlier: «سافـر»، «الفـرق»، «مصـوّر»، «قصـره»، «الجـوارح». The builder warns on a wrong placement.
- Never inside Quran text (﴿…﴾), never in the hadith card, never on a kept `^word` unless it was written the same way in the caption before. The series label may have one.

## 5. The fixed-word trick `^word`

When consecutive captions share a word he keeps returning to («لثـواب الجهـاد» → «وعظيم أجر ^الجهـاد»), write it in the next caption with `^` — it stays pinned exactly where it was and only the new words animate in. Spell it identically in both captions (including the tatweel). Use it once or twice per reel at most.

## 6. Line breaks `/` — don't

Every caption is **one line**, including the closing verse or question (team preference: «﴿أَلْهَاكُمُ *التَّكَاثُرُ*﴾» on one line, not one word per line). If a caption is too long for one line, split it into two consecutive captions instead. `/` exists in the markup only for a case the user explicitly asks for.

## 7. Fonts

Arsenica Arabic Antiqua (captions, label) and KA Typical Naskh (paper/card text) are the style's fonts. Note: the Arsenica files are **TRIAL** versions (licensing for published work is the team's call) and their **Latin digits 0–9 render as "TRIAL" stamps** — the builder converts digits in on-screen text to Arabic-Indic (٠–٩) and excludes 0–9 from Arsenica, so write numbers either way, but check numbers in snapshots. If the team buys the full font, drop the files into `brand/fonts/` with the same names. Thmanyah is installed on this Mac as an alternative Arabic family if the user ever wants to switch (`"theme": {"fonts": {...}}` + `@font-face` in `scripts/build.mjs`) — but the reference style is Arsenica.

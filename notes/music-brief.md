# Kerf: music brief

For Darren, about making music for Kerf with Gemini Lyria (or any other source).

**What plays today**
- "Morning shift": a built-in piece the browser plays from rules (`src/sound/music-score.ts`).
  Slow chords in D major at 76 beats a minute, a bass, a mallet tune, light percussion.
- It is a stand-in. Nobody has listened to it yet: it was balanced by measurement only.

**How to add your own music**
1. Put the files in `public/music/` (MP3 or M4A; WAV works but is large).
2. List them in `public/music/tracks.json`:
   ```json
   {
     "tracks": [
       { "file": "shift-change.mp3", "title": "Shift change" },
       { "file": "night-shift.mp3", "title": "Night shift", "volume": 0.8 }
     ]
   }
   ```
3. Reload the game. "Settings" then says "Playing: Shift change".

- With files listed, the built-in piece no longer plays.
- Tracks play in the order listed and start again from the first. Each fades into the next
  over 2.5 seconds, and a single track fades into itself, so a file does not need a perfect
  loop point.
- `volume` (0 to 1) is optional: turn one loud track down to match the others.
- A file that fails to load is skipped. If none loads, the built-in piece plays.

**What to ask Lyria for** (my suggestion)
- Instrumental only, no vocals, no spoken words.
- Key of D major, about 76 beats a minute. The game's chimes (payment, level up, the "under
  the limit" chime) are tuned to D major, so they stay in tune with the music.
- Calm and steady: music to think by. No big drum hits, no build-ups and drops.
- Leave the bright middle range uncrowded (about 1 to 4 kHz): the drill, the saw and the
  chimes live there.
- A soft start and a soft end, so the fade between tracks is smooth.
- Three or four tracks of whatever length it gives. More variety matters more than length.

Example prompts:
- "Calm instrumental lo-fi for a small workshop in the morning. D major, 76 BPM. Warm electric
  piano chords, soft mallet melody, light brushed percussion, round bass. No vocals. Steady and
  unhurried, soft intro and soft ending."
- "Gentle ambient instrumental, D major, 76 BPM. Slow warm synth pads, sparse kalimba notes with
  echo, very light shaker. No drums, no vocals. Feels like a quiet factory floor at dawn."
- "Relaxed instrumental with a light industrial feel, D major, 76 BPM. Muted guitar, soft
  marimba, a quiet ticking rhythm like a conveyor, warm bass. No vocals, no sudden changes."

**Loudness**
- Bring each file to the same loudness before adding it, so no track jumps out:
  `ffmpeg -i in.wav -af loudnorm=I=-16:TP=-1.5 -b:a 160k out.mp3`
- At that loudness a file plays as loud as the built-in piece.

**Still to decide (Darren)**
- Whether Lyria's terms allow its output in a public game. Check before deploying.

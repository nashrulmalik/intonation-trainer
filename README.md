# Intonation trainer

A prototype that helps non-native speakers, Indonesian speakers in particular, practice
American English intonation with one phrase: listen, record, compare pitch curves, get one tip, retry.

There is no backend. Recordings stay in memory on the device and are gone when the page closes.

## Run it

```bash
npm install
npm run dev
```

Run the tests with `npm test`. The microphone works only on `localhost` or over HTTPS.

## Files you supply or edit

- `public/audio/reference.wav`: the reference clip. The app says so if it is missing.
- `public/phrase.json`: the text and the timing of each syllable, in seconds from the start of
  the clip. **The timings in the repository are placeholders**: measure your own clip, for example
  in Praat or Audacity. `stressedSyllable` counts from 0. `finalDirection` is `"fall"` or `"rise"`.

If the clip and `phrase.json` disagree, for example because the highest pitch is on another
syllable, the page shows a setup note.

## How it works

`src/analysis` holds pure functions with no browser or React code:

1. `pitch.ts`: low-pass filter, pitchy, drop unclear and quiet frames, repair octave jumps
   (`octave.ts`), smooth, convert to semitones from the speaker's median.
2. `align.ts`: DTW on speech sounds (MFCCs), not on pitch. Aligning on pitch would stretch a
   peak on the wrong syllable until it matched, hiding the mistake.
3. `tip.ts`: choose the biggest problem. All limits are in `THRESHOLDS`. They are first guesses,
   checked only with synthetic sounds, and need tuning with real learners.

## Deployment

Every push to `main` runs the tests and the build, then publishes to GitHub Pages
(`.github/workflows/deploy.yml`). Pull requests are tested but not published.

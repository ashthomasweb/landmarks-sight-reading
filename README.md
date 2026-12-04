# Landmarks: staff to keys

A phone-friendly trainer for linking a note on the grand staff to its key on the piano. You read the note, find the key without looking down, and play it. The app listens and times you, then shows you the slowest spots on your map.

## Host it free on GitHub Pages (about 5 minutes)

1. Create a new **public** repo on GitHub, for example `landmarks`.
2. On the repo page, click **Add file → Upload files**, drag in every file from this folder, and commit.
3. Open **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. About a minute later, the site is live at `https://<your-username>.github.io/landmarks/`.
5. Open that address on your phone. Then:
   - **iPhone:** Share → *Add to Home Screen*
   - **Android:** ⋮ → *Install app*

   It now opens full-screen and works offline after the first visit.

The microphone only works over HTTPS, and GitHub Pages provides HTTPS automatically. If you'd rather use a different host, Cloudflare Pages and Netlify (drag the folder onto app.netlify.com/drop) both work the same way: it's plain static files with no build step.

## Inputs

- **Microphone:** put the phone on the music stand. Play without the sustain pedal, and lift each key before the next card.
- **MIDI:** detection is exact, octaves included. It works in Chrome on Android and on desktop, but not in Safari on iPhone or iPad.
- **Self-check:** no audio at all. You tap to reveal the answer and grade yourself.

## Your progress

Progress is saved in the browser's `localStorage` on each device. Nothing is sent anywhere. To back it up or move it to another device, open **Progress → Export progress**. On iPhone, this opens the share sheet so you can save to Files, iCloud Drive, or AirDrop. On the other device, use **Import…** to load the file.

## Levels

| Level | Notes |
|---|---|
| Anchors | Bass F (F3), Middle C, Treble G (G4) |
| + the Cs | adds C3 and C5 |
| Outer guides | adds Low C (C2), Bass G (G2), Top F (F5), High C (C6) |
| Landmark ±1 | every landmark plus the white keys a step either side |
| Landmark ±2 | adds the keys a third away |
| Everything | every white key from C2 to C6 |

The **Notes** setting switches between single notes, dyads, and a mix of both. A dyad's bottom note comes from the current level, and its top note is a 2nd through a 7th above it.

Cards you're slow on or miss come back more often. A card counts as **fluent** once you've answered it at least 3 times, with an average under 1.5 s and fewer than 20% misses. The Progress screen colors the keyboard by speed.

## How the mic detection works

`detector.js` runs a zero-padded FFT on about 170 ms of audio, starting roughly 220 ms after the attack. It then fits a harmonic comb for each candidate note. An empty partial counts against its note, which stops the detector from reading a note an octave too low or too high. For dyads, it searches every possible pair of notes.

It was tested on real piano recordings (the Salamander Grand samples), filtered and mixed with noise to sound like a phone mic:

- single white keys C2–C6: 29/29 correct
- same-staff dyads, 2nds through 7ths: 135/138 correct

The few misses were dyads in the lowest octave. Octave dyads are left out in mic mode because the top note's overtones all overlap the bottom note's.

To debug on a device, open the page with `?debug` to log each detection to the console.

## Files

`index.html` (layout and styles) · `app.js` (app logic) · `detector.js` (pitch detection) · `vexflow-bravura.js` (VexFlow 4.2.5 notation, MIT) · `sw.js` and `manifest.webmanifest` (offline use and home-screen install) · icons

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
  iOS turns off a web app's mic when the app goes to the background or the phone locks. **Start session** reconnects it automatically. If the mic goes silent during a session, a **Reconnect mic** button appears.
- **MIDI:** detection is exact, octaves included. It works in Chrome on Android and on desktop, but not in Safari on iPhone or iPad.
- **Self-check:** no audio at all. You tap to reveal the answer and grade yourself.

## Your progress

Progress is saved in the browser's `localStorage` on each device. Nothing is sent anywhere. To back it up or move it to another device (your custom sets included), open **Progress → Export progress**. On iPhone, this opens the share sheet so you can save to Files, iCloud Drive, or AirDrop. On the other device, use **Import…** to load the file.

## Sessions

Tap **Start session** to get a 5-second count-in. The clock starts when the first note appears, so the first card's time is as fair as the rest.

A session ends when you tap **End**, change what you're drilling (the set, notes mode, or hands), or switch away from the app. After that, you start a new session with another count-in, so time spent away never counts against a card. Any single response longer than 20 seconds is left out of your stats.

## Sets

The built-in sets run from **Anchors** (Bass F, Middle C, Treble G) through **+ the Cs**, **Outer guides** (adds C2, G2, F5, C6), **Landmark ±1**, and **Landmark ±2**, up to **Everything** (every white key from C2 to C6).

**Combine sets:** tap chips to add or remove sets. Every selected set's notes are drilled together, and a note that's in two sets counts as one card. At least one set always stays selected. In the Sets screen, **Use only** selects just that set.

To make your own, tap **＋ Sets → New set**, name it, and tap the notes you want. Gold outlines mark the landmarks.

**Weak spots** ranks every white key on your full map by average time plus misses. It takes the 4, 6, or 10 weakest, then adds each one's nearest landmark so you're always practicing against a reference point you know. Rebuild it whenever you like and it refreshes from your latest stats.

The **Notes** setting switches between single notes, dyads, and a mix. A dyad's bottom note comes from the set, and its top note is a 2nd through a 7th above it.

## Hands and fingerings

Choose a hands mode in **Settings → Hands**:

- **By staff:** treble notes are right hand, bass notes are left hand.
- **Either:** notes from Bass F (F3) to Treble G (G4) are given to either hand at random. Notes outside that span keep their usual hand.
- **RH only** / **LH only:** drills one hand, using only the notes it can reach.

Each card shows a colored badge for the hand. With **Show fingerings** on, the card also asks for a specific finger, as in "RH, 4, on F3." Finger numbers go above the note for RH and below it for LH, with the top number for the top note. For dyads, finger pairs fit the interval (a 3rd might be 1-3, 2-4, or 3-5).

The mic can't tell which hand or finger you used, so that part is on the honor system. It still checks the notes. Stats are tracked separately for each hand, so a left-hand G4 is its own card. The Progress keyboard combines both hands into one map.

**Even coverage.** The order is random, but within a session no card gets more than about one rep ahead of the least-practiced card in the set, and the same staff position never appears twice in a row. Among the cards allowed next, slow or missed cards are a little more likely, and so are cards with fewer all-time reps than the set's average, so lifetime counts even out across sessions too. For heavy focus on trouble spots, build a **Weak spots** set.

**Fingerings are balanced and tracked the same way.** Every finger-and-note combination (for example, F3 with RH 4) has its own speed and accuracy record. On each card, no fingering gets more than about one rep ahead of the least-practiced fingering. Among those, slower fingerings come up a little more often. **Progress** shows a grid of hand × finger (average time and reps) and the slowest note + finger combinations. A card counts as **fluent** once you've answered it at least 3 times, with an average under 1.5 s and fewer than 20% misses.

## Progress

The top of the screen shows how many notes you've played, your total reps, and your overall percent correct. Below that is the keyboard heat map, then a **catalog of every white key** from C2 to C6. Each row shows reps, ✓ (right on the first try), ✗ (wrong first try), percent correct, and average time. Sort the catalog by pitch, weakest first, or most played. Tap a note to see it broken down by staff, hand, and finger. The catalog covers single notes only. Dyads are still recorded but aren't shown for now.

## How the mic detection works

`detector.js` runs a zero-padded FFT on about 170 ms of audio, starting roughly 220 ms after the attack. It then fits a harmonic comb for each candidate note. An empty partial counts against its note, which stops the detector from reading a note an octave too low or too high. For dyads, it searches every possible pair of notes.

It was tested on real piano recordings (the Salamander Grand samples), filtered and mixed with noise to sound like a phone mic:

- single white keys C2–C6: 29/29 correct
- same-staff dyads, 2nds through 7ths: 135/138 correct

The few misses were dyads in the lowest octave. Octave dyads are left out in mic mode because the top note's overtones all overlap the bottom note's.

To debug on a device, open the page with `?debug` to log each detection to the console.

## Files

`index.html` (layout and styles) · `app.js` (app logic) · `detector.js` (pitch detection) · `vexflow-bravura.js` (VexFlow 4.2.5 notation, MIT) · `sw.js` and `manifest.webmanifest` (offline use and home-screen install) · icons

# MyFit 💪

A personal strength & muscle tracker that installs on Android as an app (PWA). Works offline; data is stored on your phone.

**Program:** 3 full-body dumbbell sessions per week (Day A → B → C), ~20–30 minutes, built for a beginner returning to exercise. Equipment: dumbbells, flat bench, exercise mat, walkpad. Low on bending down — dumbbells live on the bench between sets and mat exercises are always last. The walkpad is used for the warm-up and for a weekly walking goal (default 150 min).

## Features
- Tick off each set / exercise as you go, log weight and reps
- Rest timer (vibrates when done) after each ticked set
- "How to" for every exercise: steps, key cues, common mistakes + link to form videos
- Remembers last weight/reps and tells you when to go heavier
- Weeks 1–2 ease-in (2 sets), then 3 sets
- History, weekly count and week streak (Sunday through Saturday, local time)
- Walkpad log (minutes + optional km) with a weekly walking goal
- Gamified: XP & levels, 17 badges, personal-record alerts, and satisfying ticks (pop animation, particles, sound, vibration) with a confetti celebration when you finish. Sound/vibration can be turned off in Settings.
- RPG mode (Kairosoft-style pixel art): a pixel hero whose STR/END/VIT/CORE stats grow with your training, a weekly boss you damage with every set and walk, loot chests after each workout, and armour upgrades for defeating bosses.
- Hardcore, 1 life: if a weekly boss is still standing at 12:00 AM Sunday (local time), your hero dies and restarts at Lv 1 (armour, gold, loot, stats and boss trophies are lost). Your workout log, weights, PRs and badges are never deleted.
- Modern pixel-art look inspired by Shovel Knight (`pixel.css`): pixel fonts bundled in `fonts/` (Press Start 2P and Pixelify Sans, SIL Open Font License), framed navy panels with gold trim, glossy gauge bars and chiptune sounds. Delete the `pixel.css` line in `index.html` to go back to the plain theme.
- Backup export/import

## Put it on GitHub & your phone

1. Create a new repository on <https://github.com/new> named `myfit` (Public — required for free GitHub Pages; leave "Add README" unticked).
2. In this folder run:
   ```powershell
   git remote add origin https://github.com/<your-username>/myfit.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. After ~1 minute your app is live at `https://<your-username>.github.io/myfit/`.
5. On your Android phone open that link in **Chrome** → ⋮ menu → **Add to Home screen / Install app**.

## Editing the workouts
All exercises and the A/B/C plan are in [`exercises.js`](exercises.js). Push changes to GitHub and the app updates next time you open it online.

## Run locally
```powershell
python -m http.server 8000
```
Then open <http://localhost:8000>.

> General fitness guidance, not medical advice. Check with a doctor if you have heart, joint or back concerns.

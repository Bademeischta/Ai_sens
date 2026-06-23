# Valorant Aim Trainer &amp; Sensitivity Finder

A browser-based aim trainer that **replicates Valorant's sensitivity system, FOV
and mouse feel** so you can find your ideal sensitivity and drill aim mechanics
(tracking, flicking, micro-adjustments, reaction) without launching the game.

Built with **Vanilla JS + HTML5 Canvas + Vite**. No backend, no login, fully
offline-capable. Chart.js (CDN) is used for the analytics graphs.

---

## Run locally

```bash
npm install
npm run dev      # starts Vite dev server (prints a localhost URL)
```

Then open the printed URL in a desktop browser (Chrome/Edge/Firefox).
Mouse + Pointer Lock are required — this is a desktop-only tool.

Other scripts:

```bash
npm run build    # production build into dist/
npm run preview  # preview the production build
```

---

## How sensitivity conversion works

Valorant rotates the camera by **`0.07 × in-game-sens` degrees per mouse count**.
With a mouse reporting `DPI` counts per inch this gives:

```
cm_per_360 = (360 × 2.54) / (DPI × sens × 0.07)
           = 914.4 / (DPI × sens × 0.07)
```

Examples (verified against public pro data):

| Player | DPI | Sens  | cm/360 |
|--------|-----|-------|--------|
| TenZ   | 800 | 0.485 | ~33.7  |
| (avg)  | 800 | 0.35  | ~46.7  |

The app lets you:

- Enter **DPI + sens** and see **cm/360** + **eDPI** live.
- Enter a target **cm/360** and **back-calculate** the matching in-game sens.
- Compare against a **pro preset library** (TenZ, Aspas, Demon1, cNed, yay, ScreaM…).
- Toggle the **Windows pointer-speed slider** (6/11 = default, no acceleration).

Mouse input is captured via the **Pointer Lock API**. Raw `movementX/movementY`
are converted to camera rotation using the formula above, then projected with a
perspective (tan) projection whose focal length is derived from the configured
**horizontal FOV (103° at 16:9)** — so on-screen distances feel 1:1 with the game.
4:3 and 16:10 aspect ratios auto-select their matching FOV.

---

## Training scenarios

Select from the sidebar. Click the canvas to lock the mouse, **ESC** ends the run.

| Scenario | What it trains | Key metrics |
|----------|----------------|-------------|
| **Static Click** | Precision clicking on waves of 1/3/5 targets | accuracy %, avg reaction, misclicks, consistency |
| **Tracking** | Holding aim on a moving target (sine / figure-8 / random / strafe) | time-on-target %, avg distance, smoothness |
| **Flick** | Flicking to randomly-spawned targets from center | accuracy, avg error angle, overshoot/undershoot bias |
| **Micro-Adjust** | Fine control on a small jittering target | smoothness, jitter score, time-on-target |
| **Speed Benchmark** | 30s burst — hit as many targets as possible | hits/sec, accuracy, reaction, speed score |
| **Duel Simulation** | React to an enemy peeking from common angles | reaction time (ms), best RT, consistency |

The crosshair is always centered (as in Valorant); moving the mouse rotates the
view and world-anchored targets move accordingly.

---

## Sensitivity Finder

The core feature — converge on your ideal sensitivity:

- **Manual Comparison (A/B):** set Sensitivity A and B, run the same scenario
  with each, see a side-by-side composite/accuracy diff.
- **Auto-Optimization:** pick a sens range + step + seconds-per-sens. The app
  rotates through each sensitivity running a benchmark, then plots a
  **performance curve** (sens vs composite score) and **recommends the best**.

### Composite score

```
composite = accuracy×0.40 + reaction_speed×0.30 + tracking×0.30   (all 0–100)
```

Components that a scenario doesn't measure are re-normalized out, so partial
scenarios still produce a sensible 0–100 number.

---

## Crosshair system

Replicates Valorant's crosshair options with a live preview, applied across all
scenarios: center dot, inner/outer lines (length, thickness, offset, opacity),
color picker, outlines, and movement/firing-error expansion.

---

## Analytics dashboard

After each run (dark Valorant-themed UI): composite score, accuracy with
headshot/body zones, **reaction-time histogram**, **tracking timeline**,
**click heatmap** (Δ from target center), consistency score, and
**session vs personal best**. All sessions persist to **localStorage**; you can
**lock in** a sensitivity and track composite progress over time.

---

## Settings

DPI, in-game sens, live cm/360, Windows pointer slider, aspect/FOV, target color
&amp; size, background (plain / grid / map tile), Web-Audio hit/miss sounds, FPS
counter, and fullscreen toggle.

---

## Project structure

```
valorant-aim-trainer/
├── index.html            # shell: sidebar, canvas, overlays
├── style.css             # dark Valorant theme
├── package.json          # `npm run dev` (Vite)
└── src/
    ├── main.js           # app init, routing, run lifecycle, finder flows
    ├── canvas.js         # camera, projection, pointer lock, render loop
    ├── sensitivity.js    # Valorant sens math + pro presets
    ├── crosshair.js      # crosshair rendering + preview
    ├── audio.js          # Web Audio hit/miss/headshot sounds
    ├── analytics.js      # scoring + Chart.js helpers
    ├── storage.js        # settings / crosshair / history (localStorage)
    ├── ui.js             # settings, crosshair, finder, analytics panels
    └── scenarios/
        ├── base.js       # shared target model + helpers
        ├── static.js
        ├── tracking.js
        ├── flick.js
        ├── micro.js
        ├── benchmark.js
        └── duel.js
```

All code is commented in English. Runs at a stable 60fps via
`requestAnimationFrame` on mid-range hardware.

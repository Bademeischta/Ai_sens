/* ============================================================
   main.js
   App init + routing. Owns the Game instance, the scenario run
   lifecycle (pointer lock -> play -> results -> history), and the
   Sensitivity Finder flows (manual compare + auto-optimization).
   ============================================================ */

import { Game } from "./canvas.js";
import { Settings, History } from "./storage.js";
import { cmPer360 } from "./sensitivity.js";
import { unlockAudio } from "./audio.js";
import { curveChart } from "./analytics.js";
import {
  renderSettings, renderCrosshair, renderSensitivity, renderAnalytics,
  updateFooter, showCompareResult,
} from "./ui.js";

import { StaticScenario } from "./scenarios/static.js";
import { TrackingScenario } from "./scenarios/tracking.js";
import { FlickScenario } from "./scenarios/flick.js";
import { MicroScenario } from "./scenarios/micro.js";
import { BenchmarkScenario } from "./scenarios/benchmark.js";
import { DuelScenario } from "./scenarios/duel.js";

const $ = (s) => document.querySelector(s);

/* ---- elements ---- */
const canvasHost = $("#canvas-host");
const panelHost = $("#panel-host");
const canvas = $("#game-canvas");
const hud = $("#hud");
const lockOverlay = $("#lock-overlay");
const resultOverlay = $("#result-overlay");
const fpsCounter = $("#fps-counter");

/* ---- scenario registry ---- */
const SCENARIOS = {
  static:    (o) => new StaticScenario({ size: "mid", waveSize: 1, duration: 30, ...o }),
  tracking:  (o) => new TrackingScenario({ path: "sine", speed: "medium", duration: 30, ...o }),
  flick:     (o) => new FlickScenario({ size: "mid", duration: 30, ...o }),
  micro:     (o) => new MicroScenario({ size: "mid", duration: 25, ...o }),
  benchmark: (o) => new BenchmarkScenario({ size: "mid", duration: 30, ...o }),
  duel:      (o) => new DuelScenario({ size: "mid", rounds: 12, ...o }),
};

const SCENARIO_LABELS = {
  static: "Static Click", tracking: "Tracking", flick: "Flick",
  micro: "Micro-Adjust", benchmark: "Speed Benchmark", duel: "Duel Simulation",
};

const SCENARIO_OPTIONS = {
  static:    [{ key: "waveSize", label: "Targets", opts: [1, 3, 5] }, { key: "size", label: "Size", opts: ["close", "mid", "far"] }],
  tracking:  [{ key: "path", label: "Path", opts: ["sine", "figure8", "random", "strafe"] }, { key: "speed", label: "Speed", opts: ["slow", "medium", "fast", "random"] }],
  flick:     [{ key: "size", label: "Size", opts: ["close", "mid", "far"] }],
  micro:     [{ key: "size", label: "Size", opts: ["close", "mid", "far"] }],
  benchmark: [{ key: "size", label: "Size", opts: ["close", "mid", "far"] }],
  duel:      [{ key: "rounds", label: "Rounds", opts: [8, 12, 20] }],
};

/* ---- app state ---- */
const app = {
  view: null,
  pendingScenario: null,   // name of scenario armed for launch
  scenarioOpts: {},        // chosen options for the armed scenario
  runActive: false,
  finder: null,            // {mode:'optimize'|'compare', ...}
  compare: { A: null, B: null },
};

const game = new Game(canvas, hud);
game.onFinish = () => endRun();

/* ===================== routing ===================== */
function setActiveNav(predicate) {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", predicate(b));
  });
}

function showPanel(view) {
  // leaving any canvas run
  if (app.runActive) cancelRun();
  app.view = view;
  canvasHost.classList.add("hidden");
  panelHost.classList.remove("hidden");
  game.stop();
  game.scenario = null;
  setActiveNav((b) => b.dataset.view === view && !b.dataset.scenario);

  if (view === "settings") renderSettings(panelHost);
  else if (view === "crosshair") renderCrosshair(panelHost);
  else if (view === "sensitivity") renderSensitivity(panelHost);
  else if (view === "analytics") renderAnalytics(panelHost);
}

/* ===================== scenario launch ===================== */
function armScenario(name) {
  app.view = "scenario";
  app.pendingScenario = name;
  // default options
  app.scenarioOpts = {};
  (SCENARIO_OPTIONS[name] || []).forEach((o) => { app.scenarioOpts[o.key] = o.opts[0]; });

  panelHost.classList.add("hidden");
  canvasHost.classList.remove("hidden");
  resultOverlay.classList.add("hidden");
  setActiveNav((b) => b.dataset.scenario === name);

  game.scenario = null;
  game.resetCamera();
  game.start(); // render the background while overlay is shown
  showLockOverlay(name);
}

function optionControls(name) {
  const schema = SCENARIO_OPTIONS[name] || [];
  if (!schema.length) return "";
  return `<div class="lock-meta">${schema.map((o) => `
    <label class="chip">${o.label}:
      <select data-opt="${o.key}" style="background:transparent;border:none;color:var(--cyan);font:inherit">
        ${o.opts.map((v) => `<option value="${v}" ${String(app.scenarioOpts[o.key]) === String(v) ? "selected" : ""}>${v}</option>`).join("")}
      </select></label>`).join("")}</div>`;
}

function showLockOverlay(name, titleOverride, subOverride) {
  const dpi = Settings.get("dpi"), sens = Settings.get("sens");
  let progressNote = "";
  if (app.finder?.mode === "optimize") {
    const f = app.finder;
    progressNote = `<div class="lock-meta"><span class="chip">Auto-Opt <b>${f.idx + 1}/${f.values.length}</b></span><span class="chip">sens <b>${sens}</b></span></div>`;
  }
  lockOverlay.innerHTML = `
    <div class="lock-card">
      <h2>${titleOverride || "Click to Start"}</h2>
      <p>${subOverride || `${SCENARIO_LABELS[name] || name} — pointer lock captures your mouse. <kbd>ESC</kbd> exits/ends the run.`}</p>
      <div class="lock-meta">
        <span class="chip">DPI <b>${dpi}</b></span>
        <span class="chip">Sens <b>${sens}</b></span>
        <span class="chip">cm/360 <b>${cmPer360(dpi, sens).toFixed(1)}</b></span>
        <span class="chip">FOV <b>${Settings.get("fovH")}°</b></span>
      </div>
      ${progressNote}
      ${optionControls(name)}
    </div>`;
  lockOverlay.classList.remove("hidden");

  // wire option selects
  lockOverlay.querySelectorAll("[data-opt]").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      let v = e.target.value;
      if (!isNaN(Number(v))) v = Number(v);
      app.scenarioOpts[sel.dataset.opt] = v;
    });
  });
}

/* ===================== run lifecycle ===================== */
function beginRun() {
  if (!app.pendingScenario || app.runActive) return;
  const name = app.pendingScenario;
  const opts = { ...app.scenarioOpts };
  if (app.finder?.duration) opts.duration = app.finder.duration;
  const scenario = SCENARIOS[name](opts);
  game.setScenario(scenario);
  app.runActive = true;
  lockOverlay.classList.add("hidden");
  resultOverlay.classList.add("hidden");
  if (!game.running) game.start();
}

function endRun() {
  if (!app.runActive) return;
  app.runActive = false;
  const results = game.finishScenario();
  game.scenario = null;
  if (document.pointerLockElement) document.exitPointerLock();

  if (!results) return;
  results.sens = Settings.get("sens");
  results.dpi = Settings.get("dpi");
  History.add(results);

  if (app.finder?.mode === "optimize") { advanceOptimize(results); return; }
  if (app.finder?.mode === "compare") { finishCompare(results); return; }

  showResults(results);
}

// ESC / nav away while a run is active: abandon without scoring
function cancelRun() {
  app.runActive = false;
  app.finder = null;
  game.scenario = null;
  if (document.pointerLockElement) document.exitPointerLock();
}

function showResults(r) {
  const m = r.metrics || {};
  const rows = Object.entries(m).map(([k, v]) =>
    `<tr><td>${humanize(k)}</td><td><b>${v}</b></td></tr>`).join("");
  resultOverlay.innerHTML = `
    <div class="result-card">
      <h2>${SCENARIO_LABELS[r.scenario] || r.scenario} — Complete</h2>
      <div class="note">Sens ${r.sens} · cm/360 ${cmPer360(r.dpi, r.sens).toFixed(1)}</div>
      <div class="composite">${r.composite.toFixed(1)}<span style="font-size:16px;color:var(--muted)"> / 100 composite</span></div>
      <table style="margin-top:10px">${rows}</table>
      <div class="result-actions">
        <button class="btn" id="res-retry">Retry</button>
        <button class="btn ghost" id="res-analytics">View Analytics</button>
        <button class="btn ghost" id="res-done">Done</button>
      </div>
    </div>`;
  resultOverlay.classList.remove("hidden");
  $("#res-retry").addEventListener("click", () => { resultOverlay.classList.add("hidden"); showLockOverlay(r.scenario); });
  $("#res-analytics").addEventListener("click", () => { resultOverlay.classList.add("hidden"); navigate("analytics"); });
  $("#res-done").addEventListener("click", () => { resultOverlay.classList.add("hidden"); showLockOverlay(r.scenario); });
}

function humanize(k) {
  return k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())
    .replace(/Ms\b/, "(ms)").replace(/Pct\b/, "%").replace(/Px\b/, "(px)").replace(/Deg\b/, "(°)");
}

/* ===================== finder: auto-optimize ===================== */
function startOptimize({ min, max, step, duration }) {
  const values = [];
  for (let s = min; s <= max + 1e-9; s += step) values.push(+s.toFixed(4));
  if (values.length < 2) { alert("Range/step produces fewer than 2 sensitivities."); return; }
  app.finder = { mode: "optimize", values, idx: 0, scores: [], duration: duration || 20 };
  Settings.set("sens", values[0]); updateFooter();
  armScenario("benchmark");
}

function advanceOptimize(results) {
  const f = app.finder;
  f.scores.push(results.composite);
  f.idx++;
  if (f.idx < f.values.length) {
    Settings.set("sens", f.values[f.idx]); updateFooter();
    armScenario("benchmark"); // user clicks to start the next sens
  } else {
    // done — pick best, return to sensitivity panel and render curve
    const bestIdx = f.scores.indexOf(Math.max(...f.scores));
    const best = f.values[bestIdx];
    Settings.set("sens", best); updateFooter();
    const summary = { values: f.values.slice(), scores: f.scores.slice(), bestIdx, best };
    app.finder = null;
    navigate("sensitivity");
    requestAnimationFrame(() => renderOptimizeResult(summary));
  }
}

function renderOptimizeResult(summary) {
  const canvasEl = $("#opt-curve");
  const reco = $("#opt-reco");
  const progress = $("#opt-progress");
  if (progress) progress.textContent = `Tested ${summary.values.length} sensitivities.`;
  if (canvasEl) curveChart(canvasEl, summary.values, summary.scores, summary.bestIdx);
  if (reco) {
    reco.innerHTML = `<div class="stat-box" style="margin-top:12px;border-color:var(--gold)">
      <div class="label">Recommended sensitivity</div>
      <div class="value" style="color:var(--gold)">${summary.best}</div>
      <div class="note">Best composite ${summary.scores[summary.bestIdx].toFixed(1)} · cm/360 ${cmPer360(Settings.get("dpi"), summary.best).toFixed(1)} — now set as active.</div></div>`;
  }
}

/* ===================== finder: manual compare ===================== */
function startCompare({ which, sens, scenario }) {
  Settings.set("sens", sens); updateFooter();
  app.finder = { mode: "compare", which };
  armScenario(scenario);
}

function finishCompare(results) {
  const which = app.finder.which;
  app.compare[which] = { sens: results.sens, composite: results.composite, accuracy: results.accuracy };
  app.finder = null;
  navigate("sensitivity");
  requestAnimationFrame(() => {
    const container = $("#cmp-result");
    showCompareResult(container, app.compare.A, app.compare.B);
  });
}

/* ===================== navigation entry ===================== */
function navigate(view, scenario) {
  if (view === "scenario") armScenario(scenario);
  else showPanel(view);
}

/* ===================== global wiring ===================== */
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    unlockAudio();
    // manual navigation cancels any in-progress finder session
    if (app.runActive) cancelRun();
    app.finder = null;
    navigate(btn.dataset.view, btn.dataset.scenario);
  });
});

$("#sidebar-toggle").addEventListener("click", () => $("#app").classList.toggle("collapsed"));

// pointer lock: click canvas to lock; clicking while locked = shoot
canvas.addEventListener("mousedown", (e) => {
  unlockAudio();
  if (!document.pointerLockElement) {
    game.requestLock();
  } else if (app.runActive && e.button === 0) {
    game.shoot();
  }
});

lockOverlay.addEventListener("mousedown", (e) => {
  unlockAudio();
  if (e.target.closest("select")) return;
  if (!document.pointerLockElement) {
    game.requestLock();
  }
});

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  game.setLocked(locked);
  if (locked) {
    beginRun();
  } else if (app.runActive) {
    endRun(); // user pressed ESC mid-run
  }
});

// FPS counter
setInterval(() => {
  if (Settings.get("showFps") && app.view === "scenario") {
    fpsCounter.classList.remove("hidden");
    fpsCounter.textContent = `${game.fps} FPS`;
  } else {
    fpsCounter.classList.add("hidden");
  }
}, 250);

// react to settings changes that affect the live engine
window.addEventListener("vat:fov-changed", () => game.resize());
window.addEventListener("vat:fps-toggle", () => {});

// finder events from ui.js
window.addEventListener("vat:run-optimize", (e) => startOptimize(e.detail));
window.addEventListener("vat:run-compare", (e) => startCompare(e.detail));

/* ===================== boot ===================== */
updateFooter();
navigate("sensitivity"); // landing view

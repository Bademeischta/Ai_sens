/* ============================================================
   ui.js
   Builds the non-canvas panels: Settings, Crosshair, Sensitivity
   Finder, and the Analytics dashboard. Panels read/write the
   storage modules directly and dispatch window CustomEvents for
   actions that main.js must coordinate (e.g. launching the finder).
   ============================================================ */

import { Settings, Crosshair, History, LockedSens } from "./storage.js";
import { cmPer360, sensFromCm, edpi, prosWithStats } from "./sensitivity.js";
import { renderPreview } from "./crosshair.js";
import * as charts from "./analytics.js";

const $ = (sel, root = document) => root.querySelector(sel);

/** Update the sidebar footer readout. */
export function updateFooter() {
  const dpi = Settings.get("dpi");
  const sens = Settings.get("sens");
  $("#foot-dpi").textContent = dpi;
  $("#foot-sens").textContent = sens;
  $("#foot-cm").textContent = cmPer360(dpi, sens).toFixed(1);
}

function slider(label, key, min, max, step, store, fmt = (v) => v) {
  const val = store.get(key);
  return `
    <div class="row">
      <div class="grow">
        <label class="field" style="margin:0">
          <span>${label}</span>
          <input type="range" data-store-range="${key}" min="${min}" max="${max}" step="${step}" value="${val}">
        </label>
      </div>
      <div class="range-val" data-range-val="${key}">${fmt(val)}</div>
    </div>`;
}

function wireSliders(root, store, onChange) {
  root.querySelectorAll("[data-store-range]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const key = inp.dataset.storeRange;
      const v = parseFloat(inp.value);
      store.set(key, v);
      const out = root.querySelector(`[data-range-val="${key}"]`);
      if (out) out.textContent = v;
      onChange && onChange(key, v);
    });
  });
}

/* ===================== SETTINGS ===================== */
export function renderSettings(host) {
  const s = Settings.all();
  host.innerHTML = `
    <div class="panel">
      <h1>Settings</h1>
      <p class="subtitle">Mouse, FOV, visuals and audio.</p>
      <div class="grid cols-2">
        <div class="card">
          <h3>Mouse &amp; Sensitivity</h3>
          <label class="field"><span>DPI</span>
            <input type="number" id="set-dpi" value="${s.dpi}" min="100" step="50"></label>
          <label class="field"><span>Valorant in-game sensitivity</span>
            <input type="number" id="set-sens" value="${s.sens}" min="0.01" step="0.001"></label>
          <label class="field"><span>Windows pointer speed (6/11 = default, no accel)</span>
            <select id="set-win">
              ${[1,2,3,4,5,6,7,8,9,10,11].map((n) => `<option value="${n}" ${n===s.windowsSlider?"selected":""}>${n}/11${n===6?" (default)":""}</option>`).join("")}
            </select></label>
          <div class="stat-box"><div class="label">Resulting cm/360</div>
            <div class="value" id="set-cm" style="color:var(--cyan)">${cmPer360(s.dpi,s.sens).toFixed(2)} cm</div>
            <div class="note">eDPI <b id="set-edpi">${edpi(s.dpi,s.sens)}</b></div></div>
        </div>

        <div class="card">
          <h3>FOV &amp; Aspect</h3>
          <label class="field"><span>Aspect ratio</span>
            <select id="set-aspect">
              ${["16:9","16:10","4:3"].map((a)=>`<option ${a===s.aspect?"selected":""}>${a}</option>`).join("")}
            </select></label>
          <label class="field"><span>Horizontal FOV (Valorant = 103° at 16:9)</span>
            <input type="number" id="set-fov" value="${s.fovH}" min="60" max="120" step="1"></label>
          <p class="note">Valorant renders a fixed vertical FOV; the horizontal value
            changes with aspect ratio. 16:9 → 103°, 16:10 → ~96°, 4:3 → ~82°. Selecting an
            aspect auto-fills a matching FOV, which you can still override.</p>
        </div>

        <div class="card">
          <h3>Targets &amp; Background</h3>
          <label class="field"><span>Target color</span>
            <input type="color" id="set-tcolor" value="${s.targetColor}"></label>
          ${slider("Target size multiplier", "sizeMultiplier", 0.5, 2, 0.05, Settings)}
          <label class="field"><span>Background</span>
            <select id="set-bg">
              ${[["plain","Plain dark"],["grid","Grid"],["map","Map tile"]].map(([v,l])=>`<option value="${v}" ${v===s.background?"selected":""}>${l}</option>`).join("")}
            </select></label>
        </div>

        <div class="card">
          <h3>Audio &amp; Display</h3>
          <label class="toggle"><input type="checkbox" id="set-sound" ${s.soundOn?"checked":""}> Sound effects (Web Audio hit/miss)</label>
          <div style="height:10px"></div>
          <label class="toggle"><input type="checkbox" id="set-fps" ${s.showFps?"checked":""}> Show FPS counter</label>
          <div style="height:10px"></div>
          <button class="btn ghost small" id="set-fullscreen">Toggle Fullscreen</button>
        </div>
      </div>
    </div>`;

  const refresh = () => {
    const dpi = Settings.get("dpi"), sens = Settings.get("sens");
    $("#set-cm").textContent = cmPer360(dpi, sens).toFixed(2) + " cm";
    $("#set-edpi").textContent = edpi(dpi, sens);
    updateFooter();
  };

  $("#set-dpi").addEventListener("input", (e) => { Settings.set("dpi", parseFloat(e.target.value)||800); refresh(); });
  $("#set-sens").addEventListener("input", (e) => { Settings.set("sens", parseFloat(e.target.value)||0.35); refresh(); });
  $("#set-win").addEventListener("change", (e) => Settings.set("windowsSlider", parseInt(e.target.value)));
  $("#set-fov").addEventListener("input", (e) => { Settings.set("fovH", parseFloat(e.target.value)||103); window.dispatchEvent(new Event("vat:fov-changed")); });
  $("#set-aspect").addEventListener("change", (e) => {
    const a = e.target.value;
    Settings.set("aspect", a);
    const fovByAspect = { "16:9": 103, "16:10": 96, "4:3": 82 };
    Settings.set("fovH", fovByAspect[a]);
    $("#set-fov").value = fovByAspect[a];
    window.dispatchEvent(new Event("vat:fov-changed"));
  });
  $("#set-tcolor").addEventListener("input", (e) => Settings.set("targetColor", e.target.value));
  $("#set-bg").addEventListener("change", (e) => Settings.set("background", e.target.value));
  $("#set-sound").addEventListener("change", (e) => Settings.set("soundOn", e.target.checked));
  $("#set-fps").addEventListener("change", (e) => { Settings.set("showFps", e.target.checked); window.dispatchEvent(new Event("vat:fps-toggle")); });
  $("#set-fullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });
  wireSliders(host, Settings);
}

/* ===================== CROSSHAIR ===================== */
export function renderCrosshair(host) {
  const c = Crosshair.all();
  host.innerHTML = `
    <div class="panel">
      <h1>Crosshair</h1>
      <p class="subtitle">Replicates Valorant crosshair options. Applied in every scenario.</p>
      <div class="grid cols-2">
        <div class="card">
          <h3>Live Preview</h3>
          <div class="crosshair-preview"><canvas id="xhair-preview" width="260" height="200"></canvas></div>
          <div style="margin-top:12px;display:flex;gap:10px">
            <label class="field" style="margin:0;flex:1"><span>Color</span><input type="color" id="xh-color" value="${c.color}"></label>
            <button class="btn ghost small" id="xh-reset" style="align-self:flex-end">Reset to default</button>
          </div>
          <label class="toggle" style="margin-top:8px"><input type="checkbox" id="xh-outlines" ${c.outlines?"checked":""}> Outlines</label>
          <label class="toggle" style="margin-top:8px"><input type="checkbox" id="xh-error" ${c.movementError?"checked":""}> Movement / firing error</label>
        </div>

        <div class="card">
          <h3>Center Dot</h3>
          <label class="toggle"><input type="checkbox" id="xh-dot" ${c.centerDot?"checked":""}> Show center dot</label>
          ${slider("Dot thickness", "dotThickness", 1, 8, 1, Crosshair)}
          ${slider("Dot opacity", "dotOpacity", 0, 1, 0.05, Crosshair)}

          <div class="divider"></div>
          <h3>Inner Lines</h3>
          <label class="toggle"><input type="checkbox" id="xh-inner" ${c.innerShow?"checked":""}> Show inner lines</label>
          ${slider("Inner length", "innerLength", 0, 20, 1, Crosshair)}
          ${slider("Inner thickness", "innerThickness", 1, 8, 1, Crosshair)}
          ${slider("Inner offset", "innerOffset", 0, 20, 1, Crosshair)}
          ${slider("Inner opacity", "innerOpacity", 0, 1, 0.05, Crosshair)}

          <div class="divider"></div>
          <h3>Outer Lines</h3>
          <label class="toggle"><input type="checkbox" id="xh-outer" ${c.outerShow?"checked":""}> Show outer lines</label>
          ${slider("Outer length", "outerLength", 0, 20, 1, Crosshair)}
          ${slider("Outer thickness", "outerThickness", 1, 8, 1, Crosshair)}
          ${slider("Outer offset", "outerOffset", 0, 30, 1, Crosshair)}
          ${slider("Outer opacity", "outerOpacity", 0, 1, 0.05, Crosshair)}
        </div>
      </div>
    </div>`;

  const preview = $("#xhair-preview");
  const redraw = () => renderPreview(preview);
  redraw();

  const bindCheck = (id, key) => $(id).addEventListener("change", (e) => { Crosshair.set(key, e.target.checked); redraw(); });
  bindCheck("#xh-dot", "centerDot");
  bindCheck("#xh-inner", "innerShow");
  bindCheck("#xh-outer", "outerShow");
  bindCheck("#xh-outlines", "outlines");
  bindCheck("#xh-error", "movementError");
  $("#xh-color").addEventListener("input", (e) => { Crosshair.set("color", e.target.value); redraw(); });
  $("#xh-reset").addEventListener("click", () => { Crosshair.reset(); renderCrosshair(host); });
  wireSliders(host, Crosshair, redraw);
}

/* ===================== SENSITIVITY FINDER ===================== */
export function renderSensitivity(host) {
  const s = Settings.all();
  const pros = prosWithStats();
  const locked = LockedSens.get();
  host.innerHTML = `
    <div class="panel">
      <h1>Sensitivity <span class="accent">Finder</span></h1>
      <p class="subtitle">Convert, compare and converge on your ideal Valorant sensitivity.</p>

      <div class="grid cols-2">
        <div class="card">
          <h3>Converter</h3>
          <div class="grid cols-2">
            <label class="field"><span>DPI</span><input type="number" id="cv-dpi" value="${s.dpi}" step="50"></label>
            <label class="field"><span>In-game sens</span><input type="number" id="cv-sens" value="${s.sens}" step="0.001"></label>
          </div>
          <label class="field"><span>cm/360 (edit to back-calculate sens)</span>
            <input type="number" id="cv-cm" value="${cmPer360(s.dpi,s.sens).toFixed(2)}" step="0.1"></label>
          <div class="stat-grid">
            <div class="stat-box"><div class="label">cm/360</div><div class="value" id="cv-out-cm" style="color:var(--cyan)">${cmPer360(s.dpi,s.sens).toFixed(2)}</div></div>
            <div class="stat-box"><div class="label">eDPI</div><div class="value" id="cv-out-edpi">${edpi(s.dpi,s.sens)}</div></div>
          </div>
          <button class="btn small" id="cv-apply" style="margin-top:12px">Apply as active sensitivity</button>
        </div>

        <div class="card">
          <h3>Pro Comparison</h3>
          <table>
            <thead><tr><th>Player</th><th>DPI</th><th>Sens</th><th>cm/360</th><th>eDPI</th></tr></thead>
            <tbody>
              ${pros.map((p)=>`<tr class="preset-row"><td>${p.name} <span class="tag">${p.team}</span></td><td>${p.dpi}</td><td>${p.sens}</td><td><b>${p.cm.toFixed(1)}</b></td><td>${p.edpi}</td>
                <td><button class="btn ghost small" data-use-pro="${p.dpi}|${p.sens}">use</button></td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid cols-2">
        <div class="card">
          <h3>A · Manual Comparison</h3>
          <p class="note">Set two sensitivities, run the same scenario with each, then compare the last result of each here.</p>
          <div class="grid cols-2">
            <label class="field"><span>Sensitivity A</span><input type="number" id="cmp-a" value="${s.sens}" step="0.001"></label>
            <label class="field"><span>Sensitivity B</span><input type="number" id="cmp-b" value="${(s.sens*1.15).toFixed(3)}" step="0.001"></label>
          </div>
          <label class="field"><span>Scenario</span>
            <select id="cmp-scn">${["benchmark","static","flick","tracking"].map((x)=>`<option>${x}</option>`).join("")}</select></label>
          <div style="display:flex;gap:8px">
            <button class="btn small" data-run-cmp="A">Run A</button>
            <button class="btn small" data-run-cmp="B">Run B</button>
          </div>
          <div id="cmp-result" style="margin-top:14px"></div>
        </div>

        <div class="card">
          <h3>B · Auto-Optimization</h3>
          <p class="note">App rotates through a sens range, running a benchmark for each, then plots a performance curve and recommends the best.</p>
          <div class="grid cols-3">
            <label class="field"><span>Min sens</span><input type="number" id="opt-min" value="0.25" step="0.005"></label>
            <label class="field"><span>Max sens</span><input type="number" id="opt-max" value="0.45" step="0.005"></label>
            <label class="field"><span>Step</span><input type="number" id="opt-step" value="0.05" step="0.005"></label>
          </div>
          <label class="field"><span>Seconds per sens</span><input type="number" id="opt-dur" value="20" step="5"></label>
          <button class="btn" id="opt-start">Start Auto-Optimization</button>
          <div id="opt-progress" class="note" style="margin-top:10px"></div>
          <div style="height:220px;margin-top:10px"><canvas id="opt-curve" class="chart"></canvas></div>
          <div id="opt-reco"></div>
        </div>
      </div>

      <div class="card">
        <h3>Locked-in Sensitivity</h3>
        <div class="row">
          <div class="grow note">${locked.sens ? `Locked: <b>${locked.dpi} DPI @ ${locked.sens}</b> (${cmPer360(locked.dpi,locked.sens).toFixed(1)} cm/360) — progress tracked in Analytics.` : "No sensitivity locked in yet. Lock one to track progress over time."}</div>
          <button class="btn ghost small" id="lock-current">Lock current</button>
          <button class="btn ghost small" id="lock-clear">Clear</button>
        </div>
      </div>
    </div>`;

  // ---- converter ----
  const cvDpi = $("#cv-dpi"), cvSens = $("#cv-sens"), cvCm = $("#cv-cm");
  const cvRefresh = (from) => {
    const dpi = parseFloat(cvDpi.value) || 800;
    if (from === "cm") {
      const cm = parseFloat(cvCm.value) || 1;
      const sens = sensFromCm(dpi, cm);
      cvSens.value = sens.toFixed(4);
    } else {
      const sens = parseFloat(cvSens.value) || 0.35;
      cvCm.value = cmPer360(dpi, sens).toFixed(2);
    }
    const sens = parseFloat(cvSens.value) || 0.35;
    $("#cv-out-cm").textContent = cmPer360(dpi, sens).toFixed(2);
    $("#cv-out-edpi").textContent = edpi(dpi, sens);
  };
  cvDpi.addEventListener("input", () => cvRefresh("sens"));
  cvSens.addEventListener("input", () => cvRefresh("sens"));
  cvCm.addEventListener("input", () => cvRefresh("cm"));
  $("#cv-apply").addEventListener("click", () => {
    Settings.set("dpi", parseFloat(cvDpi.value) || 800);
    Settings.set("sens", parseFloat(cvSens.value) || 0.35);
    updateFooter();
  });
  host.querySelectorAll("[data-use-pro]").forEach((b) => b.addEventListener("click", () => {
    const [dpi, sens] = b.dataset.usePro.split("|");
    cvDpi.value = dpi; cvSens.value = sens; cvRefresh("sens");
  }));

  // ---- manual comparison ----
  host.querySelectorAll("[data-run-cmp]").forEach((b) => b.addEventListener("click", () => {
    const which = b.dataset.runCmp;
    const sens = parseFloat($(which === "A" ? "#cmp-a" : "#cmp-b").value);
    const scenario = $("#cmp-scn").value;
    window.dispatchEvent(new CustomEvent("vat:run-compare", { detail: { which, sens, scenario } }));
  }));

  // ---- auto-optimization ----
  $("#opt-start").addEventListener("click", () => {
    window.dispatchEvent(new CustomEvent("vat:run-optimize", {
      detail: {
        min: parseFloat($("#opt-min").value),
        max: parseFloat($("#opt-max").value),
        step: parseFloat($("#opt-step").value),
        duration: parseFloat($("#opt-dur").value),
      },
    }));
  });

  // ---- locked-in ----
  $("#lock-current").addEventListener("click", () => {
    LockedSens.set(Settings.get("dpi"), Settings.get("sens"));
    renderSensitivity(host);
  });
  $("#lock-clear").addEventListener("click", () => { LockedSens.clear(); renderSensitivity(host); });
}

/** Render a comparison result block (called from main after compare runs). */
export function showCompareResult(container, A, B) {
  if (!container) return;
  const row = (label, a, b, better) => `
    <tr><td>${label}</td><td>${a ?? "—"}</td><td>${b ?? "—"}</td>
    <td class="${better==='A'?'pill-good':better==='B'?'pill-bad':''}">${better ? "→ "+better : ""}</td></tr>`;
  const pick = (a, b) => (a == null || b == null) ? "" : (a > b ? "A" : b > a ? "B" : "");
  container.innerHTML = `
    <table>
      <thead><tr><th>Metric</th><th>A (${A?.sens ?? "—"})</th><th>B (${B?.sens ?? "—"})</th><th></th></tr></thead>
      <tbody>
        ${row("Composite", A?.composite?.toFixed(1), B?.composite?.toFixed(1), pick(A?.composite, B?.composite))}
        ${row("Accuracy %", A?.accuracy?.toFixed(1), B?.accuracy?.toFixed(1), pick(A?.accuracy, B?.accuracy))}
      </tbody>
    </table>`;
}

/* ===================== ANALYTICS ===================== */
export function renderAnalytics(host) {
  const all = History.all();
  const last = all[0];
  host.innerHTML = `
    <div class="panel">
      <h1>Performance <span class="accent">Analytics</span></h1>
      <p class="subtitle">Dashboard for your most recent session and history.</p>
      ${last ? analyticsBody(last) : `<div class="card"><p class="note">No sessions yet. Play a scenario to populate analytics.</p></div>`}

      <div class="card">
        <h3>Session History</h3>
        ${all.length ? `<table>
          <thead><tr><th>When</th><th>Scenario</th><th>Sens</th><th>Composite</th><th>Accuracy</th><th>Key metric</th></tr></thead>
          <tbody>${all.slice(0,40).map(rowFor).join("")}</tbody></table>` : `<p class="note">Empty.</p>`}
        ${all.length ? `<button class="btn ghost small" id="hist-clear" style="margin-top:12px">Clear history</button>` : ""}
      </div>

      <div class="card">
        <h3>Progress on Locked Sensitivity</h3>
        <div style="height:240px"><canvas id="an-progress" class="chart"></canvas></div>
      </div>
    </div>`;

  if (last) {
    // reaction histogram
    if (last.reactions && last.reactions.length) charts.reactionHistogram($("#an-react"), last.reactions);
    // timeline
    if (last.timeline && last.timeline.length) {
      const labels = last.timeline.map((_, i) => i);
      charts.lineChart($("#an-timeline"), labels, last.timeline, "Distance from target (px)");
    }
    // heatmap
    if (last.errorPoints && last.errorPoints.length) charts.heatmapScatter($("#an-heatmap"), last.errorPoints);
  }

  // progress chart for locked sens
  const locked = LockedSens.get();
  const progEl = $("#an-progress");
  if (locked.sens) {
    const runs = History.all().filter((r) => Math.abs((r.sens ?? -1) - locked.sens) < 1e-6).slice().reverse();
    if (runs.length) {
      charts.lineChart(progEl, runs.map((_, i) => i + 1), runs.map((r) => r.composite), `Composite @ ${locked.sens}`, "#f5c518");
    } else if (progEl) progEl.getContext("2d").fillText("No runs on locked sens yet.", 12, 24);
  } else if (progEl) {
    progEl.getContext("2d").fillStyle = "#8a9099";
    progEl.getContext("2d").fillText("Lock a sensitivity in the Sensitivity Finder to track progress.", 12, 24);
  }

  const clr = $("#hist-clear");
  if (clr) clr.addEventListener("click", () => { History.clear(); renderAnalytics(host); });
}

function analyticsBody(r) {
  const m = r.metrics || {};
  const best = History.best(r.scenario);
  const isPB = best && best.ts === r.ts;
  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div><h3 style="margin:0">Last session — ${r.scenario} ${isPB ? '<span class="tag" style="color:var(--gold)">PERSONAL BEST</span>' : ""}</h3>
          <div class="note">Sens ${r.sens} · ${new Date(r.ts).toLocaleString()}</div></div>
        <div class="big-number">${r.composite.toFixed(1)} <small>composite</small></div>
      </div>
      <div class="divider"></div>
      <div class="stat-grid">
        ${typeof r.accuracy === "number" ? statBox("Accuracy", r.accuracy.toFixed(1)+"%") : ""}
        ${m.avgReactionMs ? statBox("Avg Reaction", m.avgReactionMs+" ms") : ""}
        ${typeof r.tracking === "number" ? statBox("Tracking", r.tracking.toFixed(0)) : ""}
        ${m.timeOnTargetPct != null ? statBox("Time on Target", m.timeOnTargetPct+"%") : ""}
        ${m.hitsPerSecond != null ? statBox("Hits / sec", m.hitsPerSecond) : ""}
        ${m.consistency != null ? statBox("Consistency", m.consistency) : ""}
        ${m.smoothness != null ? statBox("Smoothness", m.smoothness) : ""}
        ${best ? statBox("Personal Best", best.composite.toFixed(1)) : ""}
      </div>
    </div>
    <div class="grid cols-2">
      ${r.reactions && r.reactions.length ? `<div class="card"><h3>Reaction Time Distribution</h3><div style="height:240px"><canvas id="an-react" class="chart"></canvas></div></div>` : ""}
      ${r.errorPoints && r.errorPoints.length ? `<div class="card"><h3>Click Heatmap (Δ from target center)</h3><div style="height:240px"><canvas id="an-heatmap" class="chart"></canvas></div></div>` : ""}
      ${r.timeline && r.timeline.length ? `<div class="card"><h3>Tracking Timeline</h3><div style="height:240px"><canvas id="an-timeline" class="chart"></canvas></div></div>` : ""}
    </div>`;
}

function statBox(label, value) {
  return `<div class="stat-box"><div class="label">${label}</div><div class="value">${value}</div></div>`;
}

function rowFor(r) {
  const m = r.metrics || {};
  let key = "";
  if (m.hitsPerSecond != null) key = m.hitsPerSecond + " hits/s";
  else if (m.avgReactionMs) key = m.avgReactionMs + " ms";
  else if (m.timeOnTargetPct != null) key = m.timeOnTargetPct + "% on tgt";
  return `<tr><td>${new Date(r.ts).toLocaleTimeString()}</td><td>${r.scenario}</td><td>${r.sens ?? "—"}</td>
    <td><b>${r.composite.toFixed(1)}</b></td><td>${typeof r.accuracy==="number"?r.accuracy.toFixed(0)+"%":"—"}</td><td>${key}</td></tr>`;
}

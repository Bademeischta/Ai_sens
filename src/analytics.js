/* ============================================================
   analytics.js
   Score normalization, composite scoring, and Chart.js helpers.
   ============================================================ */

/** Clamp helper. */
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Normalize reaction time (ms) to a 0-100 "speed" score.
 * 150ms (elite) -> ~100, 500ms (slow) -> ~0.
 */
export function reactionScore(ms) {
  if (!ms || ms <= 0) return 0;
  return clamp(((500 - ms) / (500 - 150)) * 100, 0, 100);
}

/**
 * Tracking score from average pixel distance to target center and the
 * target radius. On-center -> 100, one radius away on average -> ~50.
 */
export function trackingScoreFromDistance(avgDist, radius) {
  if (radius <= 0) return 0;
  return clamp(100 - (avgDist / radius) * 50, 0, 100);
}

/**
 * Composite score per spec:
 *   accuracy*0.40 + reactionSpeed*0.30 + tracking*0.30   (all 0-100)
 * Missing components are treated as their neutral baseline so partial
 * scenarios (e.g. tracking-only) still produce a sensible number.
 */
export function compositeScore({ accuracy = null, reaction = null, tracking = null }) {
  let weightTotal = 0;
  let sum = 0;
  if (accuracy !== null) { sum += accuracy * 0.4; weightTotal += 0.4; }
  if (reaction !== null) { sum += reaction * 0.3; weightTotal += 0.3; }
  if (tracking !== null) { sum += tracking * 0.3; weightTotal += 0.3; }
  if (weightTotal === 0) return 0;
  // Re-normalize against the weights actually present.
  return clamp(sum / weightTotal, 0, 100);
}

/** Standard deviation — used for consistency scoring. */
export function stdDev(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Consistency score: lower variance between shots -> higher score.
 * `spread` is the std-dev of per-shot error in px; `scale` sets the
 * px at which consistency hits ~0.
 */
export function consistencyScore(spread, scale = 60) {
  return clamp(100 - (spread / scale) * 100, 0, 100);
}

export const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

/* ----------------------- Chart.js helpers ----------------------- */

const CHART_DEFAULTS = {
  color: "#8a9099",
  grid: "rgba(255,255,255,0.06)",
  accent: "#ff4655",
  cyan: "#00e0c7",
  gold: "#f5c518",
};

function hasChart() {
  return typeof window !== "undefined" && typeof window.Chart !== "undefined";
}

const liveCharts = new WeakMap();

function mountChart(canvas, config) {
  if (!hasChart()) {
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#8a9099";
    ctx.font = "13px sans-serif";
    ctx.fillText("Chart.js not loaded (offline?)", 12, 24);
    return null;
  }
  const prev = liveCharts.get(canvas);
  if (prev) prev.destroy();
  const chart = new window.Chart(canvas.getContext("2d"), config);
  liveCharts.set(canvas, chart);
  return chart;
}

const axisStyle = {
  ticks: { color: CHART_DEFAULTS.color },
  grid: { color: CHART_DEFAULTS.grid },
};

/** Histogram of reaction times (ms). */
export function reactionHistogram(canvas, times) {
  const buckets = {};
  const size = 50;
  times.forEach((t) => {
    const b = Math.floor(t / size) * size;
    buckets[b] = (buckets[b] || 0) + 1;
  });
  const labels = Object.keys(buckets).map(Number).sort((a, b) => a - b);
  mountChart(canvas, {
    type: "bar",
    data: {
      labels: labels.map((l) => `${l}-${l + size}`),
      datasets: [{ label: "Shots", data: labels.map((l) => buckets[l]), backgroundColor: CHART_DEFAULTS.accent }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: axisStyle, y: { ...axisStyle, beginAtZero: true } },
    },
  });
}

/** Generic timeline / line chart. */
export function lineChart(canvas, labels, data, label, color = CHART_DEFAULTS.cyan) {
  mountChart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label, data, borderColor: color, backgroundColor: color + "33",
        tension: 0.25, fill: true, pointRadius: 2,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: CHART_DEFAULTS.color } } },
      scales: { x: axisStyle, y: axisStyle },
    },
  });
}

/** Performance curve for the auto-optimizer (sens vs composite). */
export function curveChart(canvas, sensValues, scores, bestIndex) {
  const colors = scores.map((_, i) => (i === bestIndex ? CHART_DEFAULTS.gold : CHART_DEFAULTS.cyan));
  mountChart(canvas, {
    type: "line",
    data: {
      labels: sensValues.map((s) => s.toFixed(3)),
      datasets: [{
        label: "Composite score",
        data: scores,
        borderColor: CHART_DEFAULTS.accent,
        backgroundColor: "rgba(255,70,85,0.15)",
        tension: 0.3, fill: true,
        pointRadius: 5,
        pointBackgroundColor: colors,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: CHART_DEFAULTS.color } } },
      scales: { x: { ...axisStyle, title: { display: true, text: "in-game sens", color: CHART_DEFAULTS.color } },
                y: { ...axisStyle, beginAtZero: true, max: 100 } },
    },
  });
}

/**
 * Scatter heatmap: where clicks landed relative to target centers.
 * points = [{x, y, hit}] in target-relative px (0,0 = target center).
 */
export function heatmapScatter(canvas, points) {
  mountChart(canvas, {
    type: "scatter",
    data: {
      datasets: [
        { label: "Hits", data: points.filter((p) => p.hit), backgroundColor: CHART_DEFAULTS.cyan, pointRadius: 4 },
        { label: "Misses", data: points.filter((p) => !p.hit), backgroundColor: CHART_DEFAULTS.accent, pointRadius: 4 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: CHART_DEFAULTS.color } } },
      scales: {
        x: { ...axisStyle, min: -120, max: 120, title: { display: true, text: "Δx (px)", color: CHART_DEFAULTS.color } },
        y: { ...axisStyle, min: -120, max: 120, title: { display: true, text: "Δy (px)", color: CHART_DEFAULTS.color } },
      },
    },
  });
}

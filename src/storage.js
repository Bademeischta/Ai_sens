/* ============================================================
   storage.js
   Central app state + localStorage persistence.
   Holds settings, crosshair config, and session history.
   ============================================================ */

const SETTINGS_KEY = "vat.settings.v1";
const CROSSHAIR_KEY = "vat.crosshair.v1";
const HISTORY_KEY = "vat.history.v1";
const LOCK_KEY = "vat.lockedSens.v1";

export const DEFAULT_SETTINGS = {
  dpi: 800,
  sens: 0.35,
  windowsSlider: 6,        // 6/11 default
  aspect: "16:9",          // 16:9 | 4:3 | 16:10
  fovH: 103,               // Valorant horizontal FOV at 16:9
  targetColor: "#ff4655",
  sizeMultiplier: 1.0,
  background: "grid",      // plain | grid | map
  soundOn: true,
  showFps: true,
};

export const DEFAULT_CROSSHAIR = {
  color: "#00ff7f",
  centerDot: true,
  dotThickness: 2,
  dotOpacity: 1,
  innerShow: true,
  innerLength: 6,
  innerThickness: 2,
  innerOffset: 3,
  innerOpacity: 1,
  outerShow: false,
  outerLength: 2,
  outerThickness: 2,
  outerOffset: 10,
  outerOpacity: 0.8,
  outlines: true,
  outlineOpacity: 0.6,
  movementError: true,     // crosshair expands on movement/firing
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return { ...structuredClone(fallback), ...JSON.parse(raw) };
  } catch {
    return structuredClone(fallback);
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full / disabled — ignore, state still lives in memory */
  }
}

/* ----- Settings ----- */
export const Settings = {
  data: load(SETTINGS_KEY, DEFAULT_SETTINGS),
  get(k) { return this.data[k]; },
  set(k, v) { this.data[k] = v; save(SETTINGS_KEY, this.data); },
  merge(obj) { Object.assign(this.data, obj); save(SETTINGS_KEY, this.data); },
  all() { return this.data; },
};

/* ----- Crosshair ----- */
export const Crosshair = {
  data: load(CROSSHAIR_KEY, DEFAULT_CROSSHAIR),
  get(k) { return this.data[k]; },
  set(k, v) { this.data[k] = v; save(CROSSHAIR_KEY, this.data); },
  merge(obj) { Object.assign(this.data, obj); save(CROSSHAIR_KEY, this.data); },
  all() { return this.data; },
  reset() { this.data = structuredClone(DEFAULT_CROSSHAIR); save(CROSSHAIR_KEY, this.data); },
};

/* ----- Session history ----- */
export const History = {
  list: load(HISTORY_KEY, []),
  add(entry) {
    const record = { ...entry, ts: Date.now() };
    this.list.unshift(record);
    if (this.list.length > 500) this.list.length = 500;
    save(HISTORY_KEY, this.list);
    return record;
  },
  all() { return this.list; },
  forScenario(scenario) { return this.list.filter((r) => r.scenario === scenario); },
  best(scenario) {
    const runs = this.forScenario(scenario);
    if (!runs.length) return null;
    return runs.reduce((b, r) => (r.composite > b.composite ? r : b), runs[0]);
  },
  clear() { this.list = []; save(HISTORY_KEY, this.list); },
};

/* ----- Locked-in sensitivity ----- */
export const LockedSens = {
  data: load(LOCK_KEY, { dpi: null, sens: null, lockedAt: null }),
  set(dpi, sens) {
    this.data = { dpi, sens, lockedAt: Date.now() };
    save(LOCK_KEY, this.data);
  },
  clear() { this.data = { dpi: null, sens: null, lockedAt: null }; save(LOCK_KEY, this.data); },
  get() { return this.data; },
};

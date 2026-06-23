/* ============================================================
   scenarios/base.js
   Shared helpers for all scenarios: random utilities, target
   model (placed in world angular space for FOV accuracy), and a
   base class wiring the common scenario contract.

   Scenario contract used by Game (canvas.js):
     onStart(game)            - (re)initialise state
     update(dt, game)         - advance simulation
     render(ctx, game)        - draw targets / visuals
     onMouseMove(dy, dp, game)- camera already rotated; measure here
     onShoot(game)            - left click while pointer-locked
     onStop()  -> results     - finalize + return metrics object
     hudItems() -> [{label,value}]
   ============================================================ */

import { Settings } from "../storage.js";

const DEG = Math.PI / 180;

export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const now = () => performance.now();

/** Angular radius (deg) presets — approximate Valorant head at distances. */
export const SIZE_PRESETS = {
  close: 2.2,
  mid: 1.3,
  far: 0.85,
};

/** Vertical FOV (deg) derived from current focal + canvas height. */
export function fovV(game) {
  return 2 * Math.atan((game.h / 2) / game.focal) / DEG;
}

/** A world-anchored target defined by angular position + angular radius. */
export class Target {
  constructor(yaw, pitch, radiusDeg, color) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.radiusDeg = radiusDeg;
    this.color = color || Settings.get("targetColor");
    this.alive = true;
    this.bornAt = now();
  }

  /** Screen radius in px under the current projection. */
  screenRadius(game) {
    return game.focal * Math.tan(this.radiusDeg * DEG);
  }

  draw(ctx, game, opts = {}) {
    const p = game.project(this.yaw, this.pitch);
    if (!p.visible) return null;
    const r = this.screenRadius(game);
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = opts.fill || this.color;
    ctx.globalAlpha = opts.alpha ?? 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    // headshot inner ring for feedback / scoring zones
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.stroke();
    if (opts.innerZone) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.45, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(245,197,24,0.7)";
      ctx.stroke();
    }
    ctx.restore();
    return p;
  }
}

/** Random target placed within the visible frustum, fully on-screen. */
export function randomTargetInView(game, radiusDeg, marginDeg = 1) {
  const halfH = game.fovH / 2 - radiusDeg - marginDeg;
  const halfV = fovV(game) / 2 - radiusDeg - marginDeg;
  const yaw = game.yaw + rand(-halfH, halfH);
  const pitch = game.pitch + rand(-halfV, halfV);
  return new Target(yaw, pitch, radiusDeg);
}

/** Base class providing default no-op hooks + size resolution. */
export class BaseScenario {
  constructor(opts = {}) {
    this.opts = opts;
    this.startedAt = 0;
  }
  resolveRadius() {
    const base = SIZE_PRESETS[this.opts.size || "mid"];
    return base * (Settings.get("sizeMultiplier") || 1);
  }
  onStart() {}
  update() {}
  render() {}
  onMouseMove() {}
  onShoot() {}
  onUnlock() {}
  onStop() { return null; }
  hudItems() { return []; }
}

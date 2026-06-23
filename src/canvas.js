/* ============================================================
   canvas.js
   The render engine: a yaw/pitch camera, perspective projection
   for accurate FOV, pointer-lock mouse capture, world background,
   and the requestAnimationFrame loop that drives scenarios.

   Authenticity model (matches Valorant):
   - The crosshair is ALWAYS at screen center.
   - Moving the mouse rotates the CAMERA (yaw/pitch); world-anchored
     targets move on screen accordingly.
   - Mouse counts -> degrees via sensitivity.js, so 1:1 game feel.
   - Targets are projected with a gnomonic (tan) projection whose
     focal length is derived from the configured horizontal FOV,
     so on-screen distances match the real game at that FOV.
   ============================================================ */

import { Settings, Crosshair } from "./storage.js";
import { drawCrosshair } from "./crosshair.js";
import { countsToDegrees, WINDOWS_MULTIPLIERS } from "./sensitivity.js";

const DEG = Math.PI / 180;

export class Game {
  constructor(canvas, hudEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.hudEl = hudEl;

    this.yaw = 0;       // degrees
    this.pitch = 0;     // degrees
    this.focal = 1;     // px, derived on resize
    this.dpr = window.devicePixelRatio || 1;

    this.scenario = null;
    this.running = false;
    this.locked = false;
    this.onFinish = null;     // registered by main; fired once when a scenario ends
    this._finished = false;
    this._raf = null;
    this._lastT = 0;

    // FPS tracking
    this.fps = 0;
    this._fpsAcc = 0;
    this._fpsFrames = 0;

    // Movement-error expansion state for the crosshair.
    this._expand = 0;

    this._onMouseMove = this._onMouseMove.bind(this);
    this._onResize = this.resize.bind(this);
    this._loop = this._loop.bind(this);

    window.addEventListener("resize", this._onResize);
    this.resize();
  }

  /* ---- dimensions / projection ---- */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.w = rect.width;
    this.h = rect.height;
    this.cx = this.w / 2;
    this.cy = this.h / 2;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // focal length so that the configured horizontal FOV spans the width.
    const fovH = Settings.get("fovH") * DEG;
    this.focal = (this.w / 2) / Math.tan(fovH / 2);
  }

  /** Effective horizontal FOV for the current aspect ratio. */
  get fovH() { return Settings.get("fovH"); }

  /** Project a world direction (yaw,pitch in deg) to screen px. */
  project(yawDeg, pitchDeg) {
    const dYaw = (yawDeg - this.yaw) * DEG;
    const dPitch = (pitchDeg - this.pitch) * DEG;
    // Behind the camera or beyond +/-90deg -> not visible.
    if (Math.abs(dYaw) > 1.4 || Math.abs(dPitch) > 1.4) {
      return { x: 0, y: 0, visible: false };
    }
    const x = this.cx + this.focal * Math.tan(dYaw);
    const y = this.cy - this.focal * Math.tan(dPitch);
    const onScreen = x >= -50 && x <= this.w + 50 && y >= -50 && y <= this.h + 50;
    return { x, y, visible: onScreen };
  }

  /** Angular distance (deg) between camera aim and a direction. */
  angularError(yawDeg, pitchDeg) {
    const dy = yawDeg - this.yaw;
    const dp = pitchDeg - this.pitch;
    return Math.hypot(dy, dp);
  }

  resetCamera() { this.yaw = 0; this.pitch = 0; }

  /* ---- scenario lifecycle ---- */
  setScenario(scenario) {
    this.scenario = scenario;
    this._finished = false;
    this.resetCamera();
    if (scenario && scenario.onStart) scenario.onStart(this);
  }

  /** A scenario calls this (e.g. timer elapsed) to request a clean end. */
  requestFinish() {
    if (this._finished) return;
    this._finished = true;
    if (this.onFinish) this.onFinish();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._lastT = performance.now();
    this._raf = requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  /** Finish the active scenario and return its results. */
  finishScenario() {
    if (this.scenario && this.scenario.onStop) return this.scenario.onStop();
    return null;
  }

  destroy() {
    this.stop();
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("mousemove", this._onMouseMove);
  }

  /* ---- pointer lock ---- */
  requestLock() { this.canvas.requestPointerLock(); }

  setLocked(locked) {
    this.locked = locked;
    if (locked) {
      document.addEventListener("mousemove", this._onMouseMove);
    } else {
      document.removeEventListener("mousemove", this._onMouseMove);
      if (this.scenario && this.scenario.onUnlock) this.scenario.onUnlock(this);
    }
  }

  _onMouseMove(e) {
    if (!this.locked) return;
    const sens = Settings.get("sens");
    const mult = WINDOWS_MULTIPLIERS[Settings.get("windowsSlider")] ?? 1;
    const dYaw = countsToDegrees(e.movementX, sens, mult);
    const dPitch = countsToDegrees(e.movementY, sens, mult);
    this.yaw += dYaw;
    this.pitch = Math.max(-89, Math.min(89, this.pitch - dPitch));

    // feed crosshair movement-error expansion
    this._expand = Math.min(14, this._expand + Math.hypot(dYaw, dPitch) * 0.6);

    if (this.scenario && this.scenario.onMouseMove) {
      this.scenario.onMouseMove(dYaw, dPitch, this);
    }
  }

  /** Left-click while locked. */
  shoot() {
    this._expand = Math.min(16, this._expand + 8); // firing error
    if (this.scenario && this.scenario.onShoot) this.scenario.onShoot(this);
  }

  /* ---- background ---- */
  _drawBackground() {
    const ctx = this.ctx;
    const bg = Settings.get("background");
    ctx.fillStyle = "#0f1011";
    ctx.fillRect(0, 0, this.w, this.h);
    if (bg === "plain") return;

    const fov = this.fovH;
    const halfV = Math.atan((this.h / 2) / this.focal) / DEG;

    ctx.lineWidth = 1;
    ctx.strokeStyle = bg === "map" ? "rgba(255,70,85,0.10)" : "rgba(255,255,255,0.07)";

    // vertical grid lines every 10deg of yaw
    const step = 10;
    const startYaw = Math.floor((this.yaw - fov) / step) * step;
    const endYaw = Math.ceil((this.yaw + fov) / step) * step;
    for (let g = startYaw; g <= endYaw; g += step) {
      const x = this.cx + this.focal * Math.tan((g - this.yaw) * DEG);
      if (x < -2 || x > this.w + 2) continue;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.h); ctx.stroke();
    }
    // horizontal grid lines every 10deg of pitch
    const startP = Math.floor((this.pitch - halfV - step) / step) * step;
    const endP = Math.ceil((this.pitch + halfV + step) / step) * step;
    for (let g = startP; g <= endP; g += step) {
      const y = this.cy - this.focal * Math.tan((g - this.pitch) * DEG);
      if (y < -2 || y > this.h + 2) continue;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.w, y); ctx.stroke();
      if (g === 0) { // horizon emphasis
        ctx.strokeStyle = "rgba(0,224,199,0.18)";
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.w, y); ctx.stroke();
        ctx.strokeStyle = bg === "map" ? "rgba(255,70,85,0.10)" : "rgba(255,255,255,0.07)";
      }
    }

    if (bg === "map") {
      // a couple of static "wall" blocks anchored in the world for reference
      this._drawWorldBlock(-25, 0, 20, 24, "rgba(255,70,85,0.06)");
      this._drawWorldBlock(25, -2, 18, 20, "rgba(245,197,24,0.05)");
    }
  }

  _drawWorldBlock(yawC, pitchC, wDeg, hDeg, fill) {
    const tl = this.project(yawC - wDeg / 2, pitchC + hDeg / 2);
    const br = this.project(yawC + wDeg / 2, pitchC - hDeg / 2);
    this.ctx.fillStyle = fill;
    this.ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }

  /* ---- main loop ---- */
  _loop(t) {
    if (!this.running) return;
    let dt = (t - this._lastT) / 1000;
    this._lastT = t;
    if (dt > 0.1) dt = 0.1; // clamp after tab switches

    // FPS
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAcc);
      this._fpsAcc = 0; this._fpsFrames = 0;
    }

    // decay crosshair expansion
    this._expand = Math.max(0, this._expand - dt * 40);

    if (this.scenario && this.scenario.update) this.scenario.update(dt, this);

    const ctx = this.ctx;
    this._drawBackground();
    if (this.scenario && this.scenario.render) this.scenario.render(ctx, this);

    const expand = Crosshair.get("movementError") ? this._expand : 0;
    drawCrosshair(ctx, this.cx, this.cy, undefined, expand);

    if (this.scenario && this.scenario.hudItems) this._renderHud(this.scenario.hudItems());

    this._raf = requestAnimationFrame(this._loop);
  }

  _renderHud(items) {
    if (!this.hudEl) return;
    this.hudEl.innerHTML = items
      .map((it) => `<div class="hud-item"><span>${it.label}</span><b>${it.value}</b></div>`)
      .join("");
  }
}

/* ============================================================
   scenarios/tracking.js
   Tracking Training — a single target glides along a path
   (sine / figure-8 / random walk / strafe sim). Keep the
   crosshair on it. Tracks avg distance, time-on-target, smoothness.
   ============================================================ */

import { BaseScenario, Target, now, rand } from "./base.js";
import { compositeScore, trackingScoreFromDistance, mean, stdDev, clamp } from "../analytics.js";

const DEG = Math.PI / 180;
const SPEEDS = { slow: 0.5, medium: 1.0, fast: 1.8, random: 1.2 };

export class TrackingScenario extends BaseScenario {
  onStart(game) {
    this.game = game;
    this.startedAt = now();
    this.duration = this.opts.duration || 30;
    this.path = this.opts.path || "sine";        // sine | figure8 | random | strafe
    this.speed = SPEEDS[this.opts.speed || "medium"];
    this.amp = 14; // degrees amplitude
    this.t = 0;
    this.centerYaw = 0;
    this.centerPitch = 0;
    this.target = new Target(0, 0, this.resolveRadius());
    // random-walk state
    this._rwYaw = 0; this._rwPitch = 0; this._rwVx = 0; this._rwVy = 0;
    // strafe state (counter-strafe style direction flips)
    this._strafeDir = 1; this._strafeTimer = 0;

    this.distances = [];   // px error per frame
    this.onTargetFrames = 0;
    this.totalFrames = 0;
  }

  _pathPos(dt) {
    this.t += dt * this.speed;
    const a = this.amp;
    switch (this.path) {
      case "figure8":
        return { y: Math.sin(this.t) * a, p: Math.sin(this.t * 2) * a * 0.5 };
      case "random": {
        // smoothed random walk
        this._rwVx += rand(-1, 1) * dt * 30 * this.speed;
        this._rwVy += rand(-1, 1) * dt * 18 * this.speed;
        this._rwVx *= 0.92; this._rwVy *= 0.92;
        this._rwYaw = clamp(this._rwYaw + this._rwVx * dt, -a, a);
        this._rwPitch = clamp(this._rwPitch + this._rwVy * dt, -a * 0.5, a * 0.5);
        return { y: this._rwYaw, p: this._rwPitch };
      }
      case "strafe": {
        // Valorant strafe: sharp left/right with brief stops
        this._strafeTimer -= dt;
        if (this._strafeTimer <= 0) { this._strafeDir *= -1; this._strafeTimer = rand(0.35, 0.9); }
        this._rwYaw = clamp(this._rwYaw + this._strafeDir * this.speed * a * dt * 1.6, -a, a);
        return { y: this._rwYaw, p: Math.sin(this.t * 0.7) * 1.2 };
      }
      case "sine":
      default:
        return { y: Math.sin(this.t) * a, p: Math.sin(this.t * 0.6) * a * 0.25 };
    }
  }

  update(dt, game) {
    const pos = this._pathPos(dt);
    this.target.yaw = this.centerYaw + pos.y;
    this.target.pitch = this.centerPitch + pos.p;

    // measure error this frame
    const errDeg = game.angularError(this.target.yaw, this.target.pitch);
    const errPx = game.focal * Math.tan(errDeg * DEG);
    this.distances.push(errPx);
    this.totalFrames++;
    if (errDeg <= this.target.radiusDeg) this.onTargetFrames++;

    if ((now() - this.startedAt) / 1000 >= this.duration) game.requestFinish();
  }

  render(ctx, game) {
    const onTgt = game.angularError(this.target.yaw, this.target.pitch) <= this.target.radiusDeg;
    this.target.draw(ctx, game, { fill: onTgt ? "#2ecc71" : this.target.color, innerZone: true });
  }

  hudItems() {
    const elapsed = (now() - this.startedAt) / 1000;
    const onPct = this.totalFrames ? (this.onTargetFrames / this.totalFrames) * 100 : 0;
    return [
      { label: "Time", value: Math.max(0, this.duration - elapsed).toFixed(1) + "s" },
      { label: "On Target", value: onPct.toFixed(0) + "%" },
    ];
  }

  onStop() {
    const radiusPx = this.target.screenRadius(this.game);
    const avgDist = mean(this.distances);
    const tracking = trackingScoreFromDistance(avgDist, radiusPx);
    const onPct = this.totalFrames ? (this.onTargetFrames / this.totalFrames) * 100 : 0;
    const jitter = stdDev(this.distances);
    const smoothness = clamp(100 - (jitter / radiusPx) * 50, 0, 100);
    const composite = compositeScore({ tracking, accuracy: onPct });
    return {
      scenario: "tracking",
      tracking,
      accuracy: onPct,
      composite,
      metrics: {
        avgDistancePx: Math.round(avgDist),
        timeOnTargetPct: Math.round(onPct),
        smoothness: Math.round(smoothness),
        jitterPx: Math.round(jitter),
      },
      timeline: this.distances,
    };
  }
}

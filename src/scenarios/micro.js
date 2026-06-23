/* ============================================================
   scenarios/micro.js
   Micro-Adjustment Training — a small target near center makes
   tiny jittery moves (simulating a peeker shoulder-jiggling).
   Tests fine motor control. Metrics: smoothness, jitter score.
   ============================================================ */

import { BaseScenario, Target, now, rand } from "./base.js";
import { compositeScore, trackingScoreFromDistance, mean, stdDev, clamp } from "../analytics.js";

const DEG = Math.PI / 180;

export class MicroScenario extends BaseScenario {
  onStart(game) {
    this.game = game;
    this.startedAt = now();
    this.duration = this.opts.duration || 25;
    this.amp = this.opts.amp || 3.2; // small degrees
    this.target = new Target(0, 0, this.resolveRadius() * 0.85);
    this._tx = 0; this._ty = 0; this._gx = 0; this._gy = 0;
    this._retarget = 0;
    this.distances = [];
    this.onTargetFrames = 0;
    this.totalFrames = 0;
  }

  update(dt, game) {
    // pick a new small goal position periodically -> jitter feel
    this._retarget -= dt;
    if (this._retarget <= 0) {
      this._gx = rand(-this.amp, this.amp);
      this._gy = rand(-this.amp * 0.6, this.amp * 0.6);
      this._retarget = rand(0.12, 0.4);
    }
    // ease toward goal
    this._tx += (this._gx - this._tx) * Math.min(1, dt * 12);
    this._ty += (this._gy - this._ty) * Math.min(1, dt * 12);
    this.target.yaw = this._tx;
    this.target.pitch = this._ty;

    const errDeg = game.angularError(this.target.yaw, this.target.pitch);
    this.distances.push(game.focal * Math.tan(errDeg * DEG));
    this.totalFrames++;
    if (errDeg <= this.target.radiusDeg) this.onTargetFrames++;

    if ((now() - this.startedAt) / 1000 >= this.duration) game.requestFinish();
  }

  render(ctx, game) {
    const onTgt = game.angularError(this.target.yaw, this.target.pitch) <= this.target.radiusDeg;
    this.target.draw(ctx, game, { fill: onTgt ? "#2ecc71" : "#f5c518", innerZone: true });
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
    const jitterScore = clamp(100 - (jitter / radiusPx) * 60, 0, 100);
    const composite = compositeScore({ tracking, accuracy: onPct });
    return {
      scenario: "micro",
      tracking,
      accuracy: onPct,
      composite,
      metrics: {
        avgDistancePx: Math.round(avgDist),
        timeOnTargetPct: Math.round(onPct),
        smoothness: Math.round(tracking),
        jitterScore: Math.round(jitterScore),
      },
      timeline: this.distances,
    };
  }
}

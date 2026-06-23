/* ============================================================
   scenarios/flick.js
   Flick Training — recenter, a target spawns at a random angle,
   flick + click. Measures accuracy, error angle, overshoot bias,
   and the angular distribution of misses.
   ============================================================ */

import { BaseScenario, Target, now, rand } from "./base.js";
import { playHit, playMiss } from "../audio.js";
import { compositeScore, reactionScore, mean } from "../analytics.js";

const DEG = Math.PI / 180;

export class FlickScenario extends BaseScenario {
  onStart(game) {
    this.game = game;
    this.startedAt = now();
    this.duration = this.opts.duration || 30;
    this.shots = 0;
    this.hits = 0;
    this.errorAngles = [];   // signed-ish magnitude of miss (deg)
    this.reactions = [];
    this.overshoots = 0;     // crosshair went past target line
    this.undershoots = 0;
    this.directions = [];    // {angle, err} for distribution viz
    this.errorPoints = [];
    this.spawn();
  }

  spawn() {
    // recenter the camera so each flick starts from the middle
    this.game.resetCamera();
    const r = this.resolveRadius();
    // place target at a fixed-ish angular distance, random direction
    const dist = rand(this.game.fovH * 0.18, this.game.fovH * 0.42);
    const ang = rand(0, Math.PI * 2);
    this.target = new Target(Math.cos(ang) * dist, Math.sin(ang) * dist * 0.6, r);
    this.spawnAngle = ang;
    this.spawnDist = Math.hypot(this.target.yaw, this.target.pitch);
    this.target.bornAt = now();
  }

  onShoot(game) {
    this.shots++;
    const err = game.angularError(this.target.yaw, this.target.pitch);
    const travelled = Math.hypot(game.yaw, game.pitch); // distance from start (center)
    this.errorAngles.push(err);
    this.directions.push({ angle: this.spawnAngle, err });

    const p = game.project(this.target.yaw, this.target.pitch);
    const hit = err <= this.target.radiusDeg;
    this.errorPoints.push({ x: p.x - game.cx, y: p.y - game.cy, hit });

    // overshoot/undershoot relative to the target's angular distance
    if (travelled > this.spawnDist + this.target.radiusDeg) this.overshoots++;
    else if (travelled < this.spawnDist - this.target.radiusDeg) this.undershoots++;

    if (hit) { this.hits++; playHit(); }
    else playMiss();
    this.spawn();
  }

  update(dt, game) {
    if ((now() - this.startedAt) / 1000 >= this.duration) game.requestFinish();
  }

  render(ctx, game) {
    this.target.draw(ctx, game, { innerZone: true });
  }

  hudItems() {
    const elapsed = (now() - this.startedAt) / 1000;
    const acc = this.shots ? (this.hits / this.shots) * 100 : 0;
    return [
      { label: "Time", value: Math.max(0, this.duration - elapsed).toFixed(1) + "s" },
      { label: "Flicks", value: this.shots },
      { label: "Accuracy", value: acc.toFixed(0) + "%" },
    ];
  }

  onStop() {
    const accuracy = this.shots ? (this.hits / this.shots) * 100 : 0;
    const avgErr = mean(this.errorAngles);
    // reaction proxy: convert avg error to a 0-100, plus accuracy
    const reaction = reactionScore(250); // flick reaction not directly timed; neutral
    const composite = compositeScore({ accuracy });
    const overshootBias = this.shots
      ? ((this.overshoots - this.undershoots) / this.shots) * 100
      : 0;
    return {
      scenario: "flick",
      accuracy,
      composite,
      metrics: {
        flicks: this.shots,
        hits: this.hits,
        avgErrorDeg: +avgErr.toFixed(2),
        overshoots: this.overshoots,
        undershoots: this.undershoots,
        overshootBiasPct: Math.round(overshootBias),
      },
      directions: this.directions,
      errorPoints: this.errorPoints,
    };
  }
}

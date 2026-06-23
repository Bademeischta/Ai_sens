/* ============================================================
   scenarios/benchmark.js
   Speed + Accuracy Benchmark — 30s burst, hit as many targets as
   possible. Reports Targets Hit per Second + accuracy. Used by the
   Sensitivity Finder to compare sensitivities.
   ============================================================ */

import { BaseScenario, Target, randomTargetInView, now } from "./base.js";
import { playHit, playMiss } from "../audio.js";
import { compositeScore, reactionScore, mean, clamp } from "../analytics.js";

export class BenchmarkScenario extends BaseScenario {
  onStart(game) {
    this.game = game;
    this.startedAt = now();
    this.duration = this.opts.duration || 30;
    this.shots = 0;
    this.hits = 0;
    this.reactions = [];
    this.errorPoints = [];
    this.target = randomTargetInView(game, this.resolveRadius());
    this.target.bornAt = now();
  }

  respawn() {
    this.target = randomTargetInView(this.game, this.resolveRadius());
    this.target.bornAt = now();
  }

  onShoot(game) {
    this.shots++;
    const err = game.angularError(this.target.yaw, this.target.pitch);
    const p = game.project(this.target.yaw, this.target.pitch);
    if (err <= this.target.radiusDeg) {
      this.hits++;
      this.reactions.push(now() - this.target.bornAt);
      this.errorPoints.push({ x: p.x - game.cx, y: p.y - game.cy, hit: true });
      playHit();
      this.respawn();
    } else {
      this.errorPoints.push({ x: 0, y: 0, hit: false });
      playMiss();
    }
  }

  update(dt, game) {
    if ((now() - this.startedAt) / 1000 >= this.duration) game.requestFinish();
  }

  render(ctx, game) {
    this.target.draw(ctx, game, { innerZone: true });
  }

  hudItems() {
    const elapsed = (now() - this.startedAt) / 1000;
    const tps = elapsed > 0 ? this.hits / elapsed : 0;
    const acc = this.shots ? (this.hits / this.shots) * 100 : 0;
    return [
      { label: "Time", value: Math.max(0, this.duration - elapsed).toFixed(1) + "s" },
      { label: "Hits/s", value: tps.toFixed(2) },
      { label: "Accuracy", value: acc.toFixed(0) + "%" },
    ];
  }

  onStop() {
    const elapsed = Math.max(0.001, (now() - this.startedAt) / 1000);
    const tps = this.hits / elapsed;
    const accuracy = this.shots ? (this.hits / this.shots) * 100 : 0;
    const avgReaction = mean(this.reactions);
    const reaction = reactionScore(avgReaction);
    // speed component folded in: normalize TPS (0..6 hits/s -> 0..100)
    const speedScore = clamp((tps / 6) * 100, 0, 100);
    const composite = compositeScore({ accuracy, reaction, tracking: speedScore });
    return {
      scenario: "benchmark",
      accuracy,
      reaction,
      composite,
      metrics: {
        targetsHit: this.hits,
        shots: this.shots,
        hitsPerSecond: +tps.toFixed(2),
        avgReactionMs: Math.round(avgReaction),
        speedScore: Math.round(speedScore),
      },
      errorPoints: this.errorPoints,
      reactions: this.reactions,
    };
  }
}

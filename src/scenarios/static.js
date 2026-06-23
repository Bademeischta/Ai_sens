/* ============================================================
   scenarios/static.js
   Static Click Training — precision. Targets spawn in waves of
   1/3/5. Click to destroy. Tracks accuracy, reaction, misclicks.
   ============================================================ */

import { BaseScenario, Target, randomTargetInView, now } from "./base.js";
import { playHit, playHeadshot, playMiss } from "../audio.js";
import { compositeScore, reactionScore, mean, stdDev, consistencyScore } from "../analytics.js";

export class StaticScenario extends BaseScenario {
  onStart(game) {
    this.game = game;
    this.startedAt = now();
    this.duration = this.opts.duration || 30; // seconds
    this.waveSize = this.opts.waveSize || 1;   // 1 / 3 / 5
    this.targets = [];
    this.shots = 0;
    this.hits = 0;
    this.headshots = 0;
    this.reactions = [];      // ms from spawn to hit
    this.errorPoints = [];    // {x,y,hit} relative to target center
    this.spawnWave();
  }

  spawnWave() {
    const r = this.resolveRadius();
    this.targets = [];
    for (let i = 0; i < this.waveSize; i++) {
      this.targets.push(randomTargetInView(this.game, r));
    }
  }

  onShoot(game) {
    this.shots++;
    // center ray = camera direction; find closest alive target within radius
    let best = null;
    let bestErr = Infinity;
    for (const t of this.targets) {
      if (!t.alive) continue;
      const err = game.angularError(t.yaw, t.pitch);
      if (err < bestErr) { bestErr = err; best = t; }
    }
    if (best && bestErr <= best.radiusDeg) {
      best.alive = false;
      this.hits++;
      const dist = bestErr / best.radiusDeg; // 0=center,1=edge
      this.reactions.push(now() - best.bornAt);
      // record landing point in screen px relative to center
      const p = game.project(best.yaw, best.pitch);
      this.errorPoints.push({ x: p.x - game.cx, y: p.y - game.cy, hit: true });
      if (dist <= 0.45) { this.headshots++; playHeadshot(); }
      else playHit();
      if (this.targets.every((t) => !t.alive)) this.spawnWave();
    } else {
      playMiss();
      this.errorPoints.push({ x: 0, y: 0, hit: false });
    }
  }

  update(dt, game) {
    if ((now() - this.startedAt) / 1000 >= this.duration) {
      game.requestFinish();
    }
  }

  render(ctx, game) {
    for (const t of this.targets) {
      if (t.alive) t.draw(ctx, game, { innerZone: true });
    }
  }

  hudItems() {
    const elapsed = (now() - this.startedAt) / 1000;
    const left = Math.max(0, this.duration - elapsed);
    const acc = this.shots ? (this.hits / this.shots) * 100 : 0;
    return [
      { label: "Time", value: left.toFixed(1) + "s" },
      { label: "Hits", value: this.hits },
      { label: "Accuracy", value: acc.toFixed(0) + "%" },
    ];
  }

  onStop() {
    const accuracy = this.shots ? (this.hits / this.shots) * 100 : 0;
    const avgReaction = mean(this.reactions);
    const reaction = reactionScore(avgReaction);
    const spread = stdDev(this.reactions);
    const composite = compositeScore({ accuracy, reaction });
    return {
      scenario: "static",
      accuracy,
      reaction,
      composite,
      metrics: {
        shots: this.shots,
        hits: this.hits,
        headshots: this.headshots,
        misses: this.shots - this.hits,
        avgReactionMs: Math.round(avgReaction),
        reactionStdMs: Math.round(spread),
        consistency: Math.round(consistencyScore(spread, 120)),
      },
      errorPoints: this.errorPoints,
      reactions: this.reactions,
    };
  }
}

/* ============================================================
   scenarios/duel.js
   Valorant Duel Simulation — an enemy "peeks" from a corner at a
   common angle after a random delay. React and click. First-person
   (camera) view. Tracks reaction time in ms across rounds.
   ============================================================ */

import { BaseScenario, Target, now, rand, randInt } from "./base.js";
import { playHeadshot, playHit, playMiss } from "../audio.js";
import { compositeScore, reactionScore, mean, stdDev, clamp, consistencyScore } from "../analytics.js";

// Common peek angles (deg yaw offset from where the player holds, + pitch).
const PEEK_ANGLES = [
  { yaw: -22, pitch: 0, label: "A main" },
  { yaw: 18, pitch: 0, label: "B site" },
  { yaw: -8, pitch: 1.5, label: "tight angle" },
  { yaw: 28, pitch: -1, label: "wide swing" },
  { yaw: 0, pitch: 0, label: "dry peek" },
];

export class DuelScenario extends BaseScenario {
  onStart(game) {
    this.game = game;
    this.startedAt = now();
    this.rounds = this.opts.rounds || 12;
    this.round = 0;
    this.reactions = [];
    this.misses = 0;
    this.earlyClicks = 0;
    this.state = "waiting";   // waiting | peeking | done
    this.enemy = null;
    this._nextAt = now() + rand(600, 1600);
  }

  _startRound() {
    const peek = PEEK_ANGLES[randInt(0, PEEK_ANGLES.length - 1)];
    const r = this.resolveRadius() * 1.1;
    this.enemy = new Target(peek.yaw, peek.pitch, r, "#ff4655");
    this.enemy.label = peek.label;
    this.enemy.bornAt = now();
    this.state = "peeking";
  }

  onShoot(game) {
    if (this.state === "waiting") {
      // clicked before the enemy peeked
      this.earlyClicks++;
      playMiss();
      return;
    }
    if (this.state !== "peeking" || !this.enemy) return;
    const err = game.angularError(this.enemy.yaw, this.enemy.pitch);
    if (err <= this.enemy.radiusDeg) {
      this.reactions.push(now() - this.enemy.bornAt);
      if (err <= this.enemy.radiusDeg * 0.45) playHeadshot(); else playHit();
      this.enemy = null;
      this.round++;
      if (this.round >= this.rounds) { this.state = "done"; game.requestFinish(); return; }
      this.state = "waiting";
      this._nextAt = now() + rand(700, 2000);
    } else {
      this.misses++;
      playMiss();
    }
  }

  update(dt, game) {
    if (this.state === "waiting" && now() >= this._nextAt) this._startRound();
    // safety: enemy that's been up too long counts as a miss and advances
    if (this.state === "peeking" && this.enemy && now() - this.enemy.bornAt > 3000) {
      this.misses++;
      this.enemy = null;
      this.round++;
      if (this.round >= this.rounds) { this.state = "done"; game.requestFinish(); return; }
      this.state = "waiting";
      this._nextAt = now() + rand(700, 1800);
    }
  }

  render(ctx, game) {
    // draw a "corner" reference wall the enemy peeks from
    this._drawCorner(ctx, game);
    if (this.state === "peeking" && this.enemy) {
      this._drawEnemy(ctx, game, this.enemy);
    }
  }

  _drawCorner(ctx, game) {
    const p = game.project(0, -8);
    if (!p.visible) return;
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(p.x - 4, 0, 8, game.h);
  }

  _drawEnemy(ctx, game, enemy) {
    const p = game.project(enemy.yaw, enemy.pitch);
    if (!p.visible) return;
    const r = enemy.screenRadius(game);
    // body silhouette
    ctx.save();
    ctx.fillStyle = "rgba(255,70,85,0.85)";
    ctx.fillRect(p.x - r * 0.7, p.y, r * 1.4, r * 3.2); // torso
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2); // head
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.stroke();
    ctx.restore();
  }

  hudItems() {
    const last = this.reactions.length ? Math.round(this.reactions[this.reactions.length - 1]) : "--";
    const avg = this.reactions.length ? Math.round(mean(this.reactions)) : "--";
    return [
      { label: "Round", value: `${this.round}/${this.rounds}` },
      { label: "Last RT", value: last + (last === "--" ? "" : "ms") },
      { label: "Avg RT", value: avg + (avg === "--" ? "" : "ms") },
    ];
  }

  onStop() {
    const avgReaction = mean(this.reactions);
    const reaction = reactionScore(avgReaction);
    const total = this.reactions.length + this.misses;
    const accuracy = total ? (this.reactions.length / total) * 100 : 0;
    const spread = stdDev(this.reactions);
    const composite = compositeScore({ accuracy, reaction });
    return {
      scenario: "duel",
      accuracy,
      reaction,
      composite,
      metrics: {
        rounds: this.round,
        avgReactionMs: Math.round(avgReaction),
        bestReactionMs: this.reactions.length ? Math.round(Math.min(...this.reactions)) : 0,
        misses: this.misses,
        earlyClicks: this.earlyClicks,
        consistency: Math.round(consistencyScore(spread, 120)),
      },
      reactions: this.reactions,
    };
  }
}

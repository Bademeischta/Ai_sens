/* ============================================================
   audio.js
   Web Audio API sound effects. Generates a Valorant-style hit
   "beep" and a dull miss thud procedurally (no asset files).
   ============================================================ */

import { Settings } from "./storage.js";

let ctx = null;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
  }
  // Browsers suspend the context until a user gesture; resume on demand.
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** A short bright two-tone beep — the classic confirmation "ding". */
export function playHit() {
  if (!Settings.get("soundOn")) return;
  const ac = ensureCtx();
  const now = ac.currentTime;

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "square";
  osc.frequency.setValueAtTime(880, now);
  osc.frequency.exponentialRampToValueAtTime(1320, now + 0.05);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.25, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.13);
}

/** A headshot-style higher, slightly richer ping. */
export function playHeadshot() {
  if (!Settings.get("soundOn")) return;
  const ac = ensureCtx();
  const now = ac.currentTime;
  [1568, 2093].forEach((f, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.2, now + 0.004 + i * 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  });
}

/** Low, short thud for a miss. */
export function playMiss() {
  if (!Settings.get("soundOn")) return;
  const ac = ensureCtx();
  const now = ac.currentTime;

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(200, now);
  osc.frequency.exponentialRampToValueAtTime(90, now + 0.1);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.15);
}

/** Must be called from a user gesture to unlock audio on some browsers. */
export function unlockAudio() {
  ensureCtx();
}

/* ============================================================
   crosshair.js
   Renders a Valorant-style crosshair (center dot + inner/outer
   lines, outlines, movement/firing error expansion).
   Used both in scenarios and the live preview.
   ============================================================ */

import { Crosshair } from "./storage.js";

function hexToRgba(hex, alpha) {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Draw the crosshair centered at (cx, cy).
 * @param ctx       canvas 2D context
 * @param cx,cy     center in pixels
 * @param cfg       crosshair config (defaults to stored config)
 * @param expand    extra px added to line offsets for movement/firing error
 */
export function drawCrosshair(ctx, cx, cy, cfg = Crosshair.all(), expand = 0) {
  ctx.save();
  ctx.lineCap = "butt";

  const drawLineSet = (length, thickness, offset, opacity) => {
    if (length <= 0) return;
    const off = offset + expand;
    const segments = [
      // [x, y, w, h] for top/bottom/left/right arms
      [cx - thickness / 2, cy - off - length, thickness, length], // top
      [cx - thickness / 2, cy + off, thickness, length],          // bottom
      [cx - off - length, cy - thickness / 2, length, thickness], // left
      [cx + off, cy - thickness / 2, length, thickness],          // right
    ];
    // Outline pass (drawn slightly larger behind the colored lines).
    if (cfg.outlines) {
      ctx.fillStyle = hexToRgba("#000000", cfg.outlineOpacity);
      for (const [x, y, w, h] of segments) {
        ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      }
    }
    ctx.fillStyle = hexToRgba(cfg.color, opacity);
    for (const [x, y, w, h] of segments) ctx.fillRect(x, y, w, h);
  };

  if (cfg.innerShow) {
    drawLineSet(cfg.innerLength, cfg.innerThickness, cfg.innerOffset, cfg.innerOpacity);
  }
  if (cfg.outerShow) {
    drawLineSet(cfg.outerLength, cfg.outerThickness, cfg.outerOffset, cfg.outerOpacity);
  }

  // Center dot
  if (cfg.centerDot) {
    const t = cfg.dotThickness;
    if (cfg.outlines) {
      ctx.fillStyle = hexToRgba("#000000", cfg.outlineOpacity);
      ctx.fillRect(cx - t / 2 - 1, cy - t / 2 - 1, t + 2, t + 2);
    }
    ctx.fillStyle = hexToRgba(cfg.color, cfg.dotOpacity);
    ctx.fillRect(cx - t / 2, cy - t / 2, t, t);
  }

  ctx.restore();
}

/** Render the crosshair onto a dedicated preview canvas. */
export function renderPreview(canvas, cfg = Crosshair.all()) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  drawCrosshair(ctx, w / 2, h / 2, cfg, 0);
}

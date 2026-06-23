/* ============================================================
   sensitivity.js
   Valorant sensitivity math + pro presets.

   Valorant yaw constant: every mouse COUNT rotates the camera by
   (0.07 * inGameSens) degrees. With a mouse reporting `DPI` counts
   per inch this yields:

     counts_per_360 = 360 / (0.07 * sens)            (counts)
     cm_per_360     = counts_per_360 / DPI * 2.54     (centimetres)

   Combined:
     cm_per_360 = (360 * 2.54) / (DPI * sens * 0.07)
                = 914.4 / (DPI * sens * 0.07)

   Sanity check: TenZ 800 DPI @ 0.485 -> ~33.7 cm/360 (matches public data).
   ============================================================ */

// Valorant rotation constant — degrees rotated per mouse count at sens 1.0
export const VALORANT_YAW = 0.07;
const INCH_TO_CM = 2.54;

/** Degrees the camera rotates for a single raw mouse count. */
export function degreesPerCount(sens) {
  return VALORANT_YAW * sens;
}

/** cm of physical mouse travel for a full 360° turn. */
export function cmPer360(dpi, sens) {
  if (dpi <= 0 || sens <= 0) return 0;
  return (360 * INCH_TO_CM) / (dpi * sens * VALORANT_YAW);
}

/** Inverse: given a target cm/360 and DPI, return the matching in-game sens. */
export function sensFromCm(dpi, cm) {
  if (dpi <= 0 || cm <= 0) return 0;
  return (360 * INCH_TO_CM) / (dpi * cm * VALORANT_YAW);
}

/** eDPI = DPI * sens — the common cross-player comparison metric. */
export function edpi(dpi, sens) {
  return dpi * sens;
}

/**
 * Convert a raw pointer-lock movement delta (in mouse counts) into the
 * camera rotation in degrees, honouring the Windows pointer-speed multiplier.
 * Windows 6/11 (default) = 1.0 (no scaling, raw 1:1). No ePP / no accel.
 */
export function countsToDegrees(deltaCounts, sens, winMultiplier = 1) {
  return deltaCounts * degreesPerCount(sens) * winMultiplier;
}

/** Windows pointer-speed slider (1..11) -> linear multiplier (6/11 = 1.0). */
export const WINDOWS_MULTIPLIERS = {
  1: 0.0625, 2: 0.125, 3: 0.25, 4: 0.5, 5: 0.75,
  6: 1.0, 7: 1.5, 8: 2.0, 9: 2.5, 10: 3.0, 11: 3.5,
};

/* ------------------------- Pro presets ------------------------- */
/* Publicly listed configs (approximate, community-sourced). cm/360 is
   computed live so the table is always internally consistent. */
export const PRO_PRESETS = [
  { name: "TenZ",   team: "Sentinels",  dpi: 800,  sens: 0.485 },
  { name: "Aspas",  team: "Leviatán",   dpi: 800,  sens: 0.30 },
  { name: "Demon1", team: "Evil Geniuses", dpi: 1600, sens: 0.30 },
  { name: "cNed",   team: "NAVI",       dpi: 400,  sens: 0.65 },
  { name: "yay",    team: "—",          dpi: 800,  sens: 0.252 },
  { name: "ScreaM", team: "—",          dpi: 400,  sens: 0.80 },
  { name: "Jett (avg)", team: "Baseline", dpi: 800, sens: 0.35 },
];

/** Return presets enriched with computed cm/360 + eDPI. */
export function prosWithStats() {
  return PRO_PRESETS.map((p) => ({
    ...p,
    cm: cmPer360(p.dpi, p.sens),
    edpi: edpi(p.dpi, p.sens),
  }));
}

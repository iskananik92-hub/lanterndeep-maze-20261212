// Shared tuning for Lanterndeep: level sizes, speeds, and resource budgets.

export const LEVELS = [
  { name: 'The Shallows', cols: 21, rows: 15, braid: 0.10, braziers: 3, oilSeconds: 170, shadeSpeed: 2.55 },
  { name: 'Crystal Galleries', cols: 31, rows: 21, braid: 0.13, braziers: 4, oilSeconds: 240, shadeSpeed: 2.8 },
  { name: 'The Drowned Deep', cols: 41, rows: 27, braid: 0.16, braziers: 5, oilSeconds: 320, shadeSpeed: 3.05 },
];

export const KEYS_PER_LEVEL = 3;
export const PLAYER_SPEED = 4.6;      // tiles per second
export const DASH_MULTIPLIER = 1.75;
export const PLAYER_RADIUS = 0.30;    // in tile units
export const LANTERN_RADIUS = 4.9;    // cells of bright light
export const EXPLORE_RADIUS = 3.8;    // cells revealed on the map
export const MAX_CHALK = 5;
export const COMPASS_CHARGES = 3;
export const SHADE_TOUCH_PENALTY = 10;  // seconds added
export const OIL_FAIL_PENALTY = 15;     // seconds added

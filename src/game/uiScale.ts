// The studio is composed at a 1220 × 760 reference window. Everything that
// belongs to the composition (stage, word, keyboard, HUD, title bar, cleared
// panel) scales together with the window so a big monitor gets a big scene
// instead of a small one floating in empty space.
export const UI_BASE_WIDTH = 1220;
export const UI_BASE_HEIGHT = 760;
export const UI_MIN_SCALE = 0.78;
export const UI_MAX_SCALE = 1.75;

export function computeUiScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 1;
  }
  const fit = Math.min(width / UI_BASE_WIDTH, height / UI_BASE_HEIGHT);
  return Math.max(UI_MIN_SCALE, Math.min(UI_MAX_SCALE, fit));
}

/** Title bar stays a fixed height for the system drag area; only its content grows a little. */
export function titleBarContentScale(uiScale: number): number {
  return Math.max(0.94, Math.min(1.28, uiScale));
}

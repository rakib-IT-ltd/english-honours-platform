/** Height limits of a writing box, in pixels, and the step of one arrow-key press. */
export const EDITOR_DEFAULT_HEIGHT = 384;
export const EDITOR_MIN_HEIGHT = 240;
export const EDITOR_KEY_STEP = 32;

/** Keeps a height between the smallest comfortable size and most of the screen (never above 1200px). */
export function clampEditorHeight(height: number, viewportHeight: number): number {
  const max = Math.max(EDITOR_MIN_HEIGHT, Math.min(1200, Math.round(viewportHeight * 0.85)));
  if (!Number.isFinite(height)) return EDITOR_DEFAULT_HEIGHT;
  return Math.min(max, Math.max(EDITOR_MIN_HEIGHT, Math.round(height)));
}

/**
 * How often the scene should render. An off-screen or backgrounded scene
 * renders nothing, and its clock pauses with it, so the cove does not jump
 * when the reader comes back; on screen it uses the current rendering budget.
 * Pure: the observers live in the hook, the pacing in
 * pacer.ts.
 */
export interface SceneActivity {
  onScreen: boolean;
  tabVisible: boolean;
  suspended: boolean;
}

/** Milliseconds between renders, or null when the scene should not render. */
export const renderIntervalFor = (
  { onScreen, tabVisible, suspended }: SceneActivity,
  targetFps: number,
): number | null =>
  onScreen && tabVisible && !suspended ? 1000 / targetFps : null;

import { createContext } from "react";
import type { createWorldGraphics } from "./worldGraphics";

/** Each live Cove owns its uniforms. Isolated species previews use their base materials. */
export const WorldGraphicsContext = createContext<ReturnType<
  typeof createWorldGraphics
> | null>(null);

import { useFrame } from "@react-three/fiber";
import type { CoveSession } from "../integration/simulation";

/** A render view of the session's two neighbouring exchange states. */
export default function CausalGrowthSampler({
  session,
  integrationRef,
  turnoverFrameRef,
}: {
  session: CoveSession;
  turnoverFrameRef?: React.MutableRefObject<(() => void) | null>;
  integrationRef: React.MutableRefObject<Record<string, number>>;
}) {
  useFrame(() => {
    session.rotationsAt(session.progress, integrationRef.current);
    turnoverFrameRef?.current?.();
  }, -2);
  return null;
}

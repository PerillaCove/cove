import { Component, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import Cove, { type Scene3DViewerHandle } from "../src/scene3d/Scene3DViewer";
import { SCENE_PLACEMENTS } from "../src/scene3d/layout";
import CovePoster from "../src/CovePoster";
import "./style.css";

const poster = "/cove/pastoral-grove-960.webp";
const posterSet = [640, 960, 1671]
  .map((width) => `/cove/pastoral-grove-${width}.webp ${width}w`)
  .join(", ");
const ids = SCENE_PLACEMENTS.flatMap(({ hotspotId }) =>
  hotspotId ? [hotspotId] : [],
);
const hotspots = [...ids, "pond"].map((id) => {
  const name = id.replace(/_/g, " ");
  const shortLabel = name.charAt(0).toUpperCase() + name.slice(1);
  return { id, shortLabel, speciesName: shortLabel, x: 0, y: 0 };
});

class SceneBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <CovePoster
        src={poster}
        srcSet={posterSet}
        sizes="100vw"
        alt="Wooded banks opening to the sea at sunset"
        state="unavailable"
      />
    ) : (
      this.props.children
    );
  }
}

function App() {
  const view = useRef<Scene3DViewerHandle>(null);
  const [active, select] = useState<string | null>(null);
  return (
    <SceneBoundary>
      <Cove
        ref={view}
        presentation="immersive"
        className="!rounded-none !border-0"
        imageSrc={poster}
        imageSrcSet={posterSet}
        imageSizes="100vw"
        hotspots={hotspots}
        activeHotspotId={active}
        onExploreSelect={(id) => {
          select(id);
          view.current?.focusHotspot({ hotspotId: id, x: 0 });
        }}
        onBackgroundSelect={() => select(null)}
        showIntegration
        legend={
          <button
            type="button"
            className="pt-world-button pt-glass pt-scene-glass absolute right-4 top-4 z-20"
            onClick={() => {
              select(null);
              view.current?.resetView();
            }}
            aria-label="Return to the inlet"
            title="Return to the inlet"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 10a8 8 0 1 1 1 6M4 4v6h6" />
            </svg>
          </button>
        }
      />
    </SceneBoundary>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

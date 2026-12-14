import "./surfaces.css";

interface MarkerHotspot {
  id: string;
  speciesName: string;
  x: number;
  y: number;
}

interface HotspotMarkerProps {
  hotspot: MarkerHotspot;
  isActive: boolean;
  isDimmed: boolean;
  forceGlow?: boolean;
  onSelect?: (hotspotId: string) => void;
}

export default function HotspotMarker({
  hotspot,
  isActive,
  isDimmed,
  forceGlow = false,
  onSelect,
}: HotspotMarkerProps) {
  const Tag = onSelect ? "button" : "span";
  return (
    <Tag
      type={onSelect ? "button" : undefined}
      className={`absolute inline-flex -translate-x-1/2 -translate-y-1/2 min-h-6 min-w-6 items-center justify-center rounded-full border-0 bg-transparent p-0 transition-opacity duration-200 ${isDimmed ? "opacity-[0.35]" : ""}`}
      style={{ left: `${hotspot.x}%`, top: `${hotspot.y}%` }}
      onPointerDown={
        onSelect
          ? (event) => {
              event.stopPropagation();
            }
          : undefined
      }
      onClick={
        onSelect
          ? (event) => {
              event.stopPropagation();
              onSelect(hotspot.id);
            }
          : undefined
      }
      aria-label={`${hotspot.speciesName} hotspot`}
    >
      <span
        className="pt-hotspot-dot"
        data-active={isActive || forceGlow}
        aria-hidden="true"
      />
    </Tag>
  );
}

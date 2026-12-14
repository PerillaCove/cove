import type { ElementId } from "./math";
import { ELEMENT_PRESENTATION, elementStyle } from "./presentation";

export default function ElementGlyph({
  element,
  className = "",
}: {
  element: ElementId;
  className?: string;
}) {
  return (
    <i
      className={`pt-element pc-element-glyph ${ELEMENT_PRESENTATION[element].glyph} ${className}`}
      style={elementStyle(element)}
      aria-hidden="true"
    />
  );
}

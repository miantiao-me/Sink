import {
  type Bounds,
  type Polygon,
  polygonBounds,
  rectPolygon,
  roundedCell,
  shapeToPolygon,
} from "./treemap-geometry";

/** Convex outer edge for the convex layout. */
export type BoundaryKind = "rectangle" | "ellipse" | "circle" | "hexagon";

const FINE = Math.PI / 32;

function ellipse({ x, y, width, height }: Bounds): Polygon {
  const count = 80;
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return {
      x: x + (width / 2) * (1 + Math.cos(angle)),
      y: y + (height / 2) * (1 + Math.sin(angle)),
    };
  });
}

/** Six-sided, stretched towards the frame's aspect but never past 1.5:1. */
function hexagon({ x, y, width, height }: Bounds): Polygon {
  const w = Math.min(width, height * 1.5);
  const h = Math.min(height, width);
  const left = x + (width - w) / 2;
  const top = y + (height - h) / 2;
  return [
    { x: left + w * 0.25, y: top },
    { x: left + w * 0.75, y: top },
    { x: left + w, y: top + h / 2 },
    { x: left + w * 0.75, y: top + h },
    { x: left + w * 0.25, y: top + h },
    { x: left, y: top + h / 2 },
  ];
}

export function boundaryPolygon(
  kind: BoundaryKind,
  frame: Bounds,
  radius: number
): Polygon {
  if (kind === "ellipse") {
    return ellipse(frame);
  }
  if (kind === "circle") {
    const size = Math.min(frame.width, frame.height);
    return ellipse({
      x: frame.x + (frame.width - size) / 2,
      y: frame.y + (frame.height - size) / 2,
      width: size,
      height: size,
    });
  }
  const polygon = kind === "hexagon" ? hexagon(frame) : rectPolygon(frame);
  if (radius < 0.5) {
    return polygon;
  }
  const { width, height } = polygonBounds(polygon);
  const limit = Math.min(width, height) * 0.45;
  return shapeToPolygon(
    roundedCell(polygon, 0, Math.min(radius, limit)).shape,
    FINE
  );
}

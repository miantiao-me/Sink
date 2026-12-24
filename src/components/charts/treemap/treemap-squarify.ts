import { at, type Bounds } from "./treemap-geometry";

/** Longest side over shortest side of the worst rectangle in a row. */
function worstAspect(row: number[], rowArea: number, side: number): number {
  const thickness = rowArea / side;
  let worst = 0;
  for (const area of row) {
    const length = area / thickness;
    worst = Math.max(worst, length / thickness, thickness / length);
  }
  return worst;
}

/**
 * Squarified treemap (Bruls, Huizing, van Wijk). Rectangles come back in the
 * order of `weights`, with areas exactly proportional to them. Order is kept,
 * so pass weights largest first for the squarest result.
 */
export function squarify(weights: readonly number[], frame: Bounds): Bounds[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const scale = total > 0 ? (frame.width * frame.height) / total : 0;
  const areas = weights.map((weight) => weight * scale);
  const result: Bounds[] = [];
  let { x, y, width, height } = frame;
  let index = 0;
  while (index < areas.length) {
    const side = Math.min(width, height);
    const row = [at(areas, index)];
    let rowArea = at(areas, index);
    let worst = worstAspect(row, rowArea, side);
    while (index + row.length < areas.length) {
      const next = at(areas, index + row.length);
      const nextWorst = worstAspect([...row, next], rowArea + next, side);
      if (nextWorst > worst) {
        break;
      }
      row.push(next);
      rowArea += next;
      worst = nextWorst;
    }
    const thickness = side > 0 ? rowArea / side : 0;
    let offset = 0;
    for (const area of row) {
      const length = thickness > 0 ? area / thickness : 0;
      result.push(
        width >= height
          ? { x, y: y + offset, width: thickness, height: length }
          : { x: x + offset, y, width: length, height: thickness }
      );
      offset += length;
    }
    if (width >= height) {
      x += thickness;
      width -= thickness;
    } else {
      y += thickness;
      height -= thickness;
    }
    index += row.length;
  }
  return result;
}

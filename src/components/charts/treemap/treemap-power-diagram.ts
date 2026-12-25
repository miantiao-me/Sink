/**
 * Area-exact convex subdivision (a Voronoi treemap level).
 *
 * Each weight gets one site; its cell in the power diagram is always a convex
 * polygon. For fixed sites there is exactly one set of site weights that gives
 * every cell its target area, and damped Newton finds it (Kitagawa, Mérigot,
 * Thibert). Alternating that with moving sites to their cell's centroid
 * (Lloyd) makes the cells compact.
 */
import {
  at,
  distanceInside,
  type Point,
  type Polygon,
  polygonArea,
  polygonBounds,
  polygonCentroid,
} from "./treemap-geometry";
import { squarify } from "./treemap-squarify";

const EPSILON = 1e-9;
const BOUNDARY = -1;

interface Diagram {
  cells: Polygon[];
  areas: number[];
  /** `borders[i][j]`: length of the edge cell i shares with cell j. */
  borders: number[][];
}

interface Site extends Point {
  weight: number;
}

interface TaggedCell {
  points: Point[];
  /** Site on the other side of the edge that starts at the same index. */
  tags: number[];
}

const EMPTY: TaggedCell = { points: [], tags: [] };

/** Keeps the part of a cell where `nx·x + ny·y <= limit`. */
function clipTagged(
  cell: TaggedCell,
  nx: number,
  ny: number,
  limit: number,
  tag: number
): TaggedCell {
  const { points, tags } = cell;
  let outside = 0;
  for (const p of points) {
    if (nx * p.x + ny * p.y - limit > EPSILON) {
      outside++;
    }
  }
  if (outside === 0) {
    return cell;
  }
  if (outside === points.length) {
    return EMPTY;
  }
  const next: TaggedCell = { points: [], tags: [] };
  let a = points.at(-1) as Point;
  let da = nx * a.x + ny * a.y - limit;
  let edge = tags.at(-1) as number;
  let index = 0;
  for (const b of points) {
    const db = nx * b.x + ny * b.y - limit;
    const inside = da <= EPSILON;
    const nextInside = db <= EPSILON;
    if (inside !== nextInside) {
      const t = da / (da - db);
      next.points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      // Leaving the half-plane starts the new edge, entering resumes the old.
      next.tags.push(inside ? tag : edge);
    }
    edge = tags[index] as number;
    if (nextInside) {
      next.points.push(b);
      next.tags.push(edge);
    }
    a = b;
    da = db;
    index++;
  }
  return next.points.length >= 3 ? next : EMPTY;
}

/** Squared distance from a site to the farthest point of its cell. */
function reachSquared(points: Point[], site: Point): number {
  let reach = 0;
  for (const p of points) {
    reach = Math.max(reach, (p.x - site.x) ** 2 + (p.y - site.y) ** 2);
  }
  return reach;
}

/** Every other site, closest first: near ones do nearly all the cutting. */
function neighbourOrder(sites: Point[]): number[][] {
  return sites.map((site, i) => {
    const distances = sites.map(
      ({ x, y }) => (x - site.x) ** 2 + (y - site.y) ** 2
    );
    return sites
      .map((_, j) => j)
      .filter((j) => j !== i)
      .sort((a, b) => at(distances, a) - at(distances, b));
  });
}

function cellOf(
  site: Site,
  sites: Site[],
  order: number[],
  start: TaggedCell
): TaggedCell {
  const power = site.x * site.x + site.y * site.y - site.weight;
  let cell = start;
  let reach = reachSquared(cell.points, site);
  for (const index of order) {
    const other = sites[index] as Site;
    const dx = other.x - site.x;
    const dy = other.y - site.y;
    const squared = dx * dx + dy * dy;
    const offset = squared + site.weight - other.weight;
    // The dividing line lies beyond the whole cell: nothing to cut.
    if (offset > 0 && offset * offset > 4 * squared * reach) {
      continue;
    }
    const limit =
      (other.x * other.x + other.y * other.y - other.weight - power) / 2;
    const next = clipTagged(cell, dx, dy, limit, index);
    if (next === EMPTY) {
      return EMPTY;
    }
    if (next !== cell) {
      cell = next;
      reach = reachSquared(cell.points, site);
    }
  }
  return cell;
}

function powerDiagram(
  positions: Point[],
  weights: number[],
  boundary: Polygon,
  order: number[][]
): Diagram {
  const sites = positions.map(
    ({ x, y }, i): Site => ({ x, y, weight: at(weights, i) })
  );
  const start = { points: boundary, tags: boundary.map(() => BOUNDARY) };
  const diagram: Diagram = { cells: [], areas: [], borders: [] };
  for (const [i, site] of sites.entries()) {
    const { points, tags } = cellOf(site, sites, at(order, i), start);
    const row = new Array<number>(sites.length).fill(0);
    for (const [k, tag] of tags.entries()) {
      if (tag !== BOUNDARY) {
        const a = at(points, k);
        const b = at(points, (k + 1) % points.length);
        row[tag] = at(row, tag) + Math.hypot(b.x - a.x, b.y - a.y);
      }
    }
    diagram.cells.push(points);
    diagram.areas.push(points.length > 0 ? polygonArea(points) : 0);
    diagram.borders.push(row);
  }
  return diagram;
}

/** Gaussian elimination with partial pivoting. Mutates its inputs. */
function solveLinear(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) {
      if (
        Math.abs(at(at(matrix, row), column)) >
        Math.abs(at(at(matrix, pivot), column))
      ) {
        pivot = row;
      }
    }
    const pivotRow = at(matrix, pivot);
    const pivotValue = at(rhs, pivot);
    matrix[pivot] = at(matrix, column);
    matrix[column] = pivotRow;
    rhs[pivot] = at(rhs, column);
    rhs[column] = pivotValue;
    for (let row = column + 1; row < n; row++) {
      const target = at(matrix, row);
      const factor = at(target, column) / at(pivotRow, column);
      if (factor === 0) {
        continue;
      }
      for (let k = column; k < n; k++) {
        target[k] = (target[k] as number) - factor * (pivotRow[k] as number);
      }
      rhs[row] = at(rhs, row) - factor * pivotValue;
    }
  }
  const solution = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let value = at(rhs, row);
    for (let k = row + 1; k < n; k++) {
      value -= at(at(matrix, row), k) * at(solution, k);
    }
    solution[row] = value / at(at(matrix, row), row);
  }
  return solution;
}

/** Newton direction: how far each site weight should move. */
function newtonStep(sites: Point[], diagram: Diagram, targets: number[]) {
  const n = sites.length;
  const matrix: number[][] = [];
  let scale = 0;
  for (let i = 0; i < n; i++) {
    const row = new Array<number>(n).fill(0);
    const site = at(sites, i);
    for (let j = 0; j < n; j++) {
      const border = at(at(diagram.borders, i), j);
      if (border > 0) {
        const other = at(sites, j);
        const distance = Math.hypot(other.x - site.x, other.y - site.y);
        const slope = border / (2 * Math.max(distance, 1e-6));
        row[j] = -slope;
        row[i] = at(row, i) + slope;
      }
    }
    scale = Math.max(scale, at(row, i));
    matrix.push(row);
  }
  // Weights are only defined up to a constant; pin that down.
  for (let i = 0; i < n; i++) {
    const row = at(matrix, i);
    row[i] = at(row, i) + scale * 1e-9 + 1e-12;
  }
  const mismatch = targets.map((target, i) => target - at(diagram.areas, i));
  return solveLinear(matrix, mismatch);
}

const relativeError = (areas: number[], targets: number[]) =>
  Math.max(
    ...targets.map((target, i) => Math.abs(at(areas, i) - target) / target)
  );

const squaredError = (areas: number[], targets: number[]) =>
  targets.reduce((sum, target, i) => sum + (at(areas, i) - target) ** 2, 0);

function solveWeights(
  sites: Point[],
  targets: number[],
  boundary: Polygon,
  start: number[],
  order: number[][],
  maxSteps: number,
  tolerance: number
) {
  let weights = start;
  let diagram = powerDiagram(sites, weights, boundary, order);
  if (diagram.areas.some((area) => area <= 0)) {
    // Equal weights are a plain Voronoi diagram: every cell exists.
    weights = sites.map(() => 0);
    diagram = powerDiagram(sites, weights, boundary, order);
  }
  for (let step = 0; step < maxSteps; step++) {
    if (relativeError(diagram.areas, targets) < tolerance) {
      break;
    }
    const direction = newtonStep(sites, diagram, targets);
    const floor = Math.min(...diagram.areas, ...targets) * 0.25;
    const before = squaredError(diagram.areas, targets);
    let length = 1;
    let accepted = false;
    while (!accepted && length > 1e-4) {
      const size = length;
      const candidate = weights.map((w, i) => w + size * at(direction, i));
      const next = powerDiagram(sites, candidate, boundary, order);
      if (
        Math.min(...next.areas) > floor &&
        squaredError(next.areas, targets) < before
      ) {
        weights = candidate;
        diagram = next;
        accepted = true;
      }
      length /= 2;
    }
    if (!accepted) {
      break;
    }
  }
  return { weights, diagram };
}

/** Pulls a point towards the polygon's centre until it is well inside. */
function pullInside(point: Point, polygon: Polygon, centre: Point): Point {
  const margin = Math.max(0, distanceInside(polygon, centre)) * 0.02;
  let result = point;
  for (let i = 0; i < 24 && distanceInside(polygon, result) <= margin; i++) {
    result = {
      x: centre.x + (result.x - centre.x) * 0.85,
      y: centre.y + (result.y - centre.y) * 0.85,
    };
  }
  return result;
}

/**
 * Start sites on the squarified layout of the same weights. Convex cells then
 * settle close to their square counterparts, which keeps the morph between the
 * two short, and nothing is random. The tiny offset breaks exact grid ties.
 */
function seedSites(weights: number[], boundary: Polygon): Point[] {
  const bounds = polygonBounds(boundary);
  const centre = polygonCentroid(boundary);
  return squarify(weights, bounds).map((rect, i) => {
    const angle = i * 2.399_963;
    const nudge = Math.min(rect.width, rect.height) * 0.04;
    return pullInside(
      {
        x: rect.x + rect.width / 2 + Math.cos(angle) * nudge,
        y: rect.y + rect.height / 2 + Math.sin(angle) * nudge,
      },
      boundary,
      centre
    );
  });
}

export interface ConvexState {
  sites: Point[];
  weights: number[];
}

/**
 * Splits a convex polygon into convex cells with areas proportional to
 * `shares`. `relaxation` is the number of Lloyd steps: 0 keeps the irregular
 * start sites, 40 or more gives settled, evenly shaped cells. Pass the
 * previous `state` to refine a close-by problem instead of starting over.
 */
export function subdivideConvex(
  shares: number[],
  boundary: Polygon,
  relaxation: number,
  previous?: ConvexState
): { cells: Polygon[]; state: ConvexState } {
  if (shares.length <= 1) {
    return {
      cells: shares.map(() => boundary),
      state: { sites: [polygonCentroid(boundary)], weights: [0] },
    };
  }
  const total = shares.reduce((sum, share) => sum + share, 0);
  const area = polygonArea(boundary);
  const targets = shares.map((share) => (share / total) * area);
  const centre = polygonCentroid(boundary);
  let sites = previous
    ? previous.sites.map((site) => pullInside(site, boundary, centre))
    : seedSites(shares, boundary);
  let weights = previous?.weights ?? shares.map(() => 0);
  const order = neighbourOrder(sites);
  for (let step = 0; step < relaxation; step++) {
    const solved = solveWeights(
      sites,
      targets,
      boundary,
      weights,
      order,
      2,
      0.02
    );
    weights = solved.weights;
    sites = solved.diagram.cells.map((cell, i) =>
      cell.length > 0 ? polygonCentroid(cell) : at(sites, i)
    );
  }
  const final = solveWeights(
    sites,
    targets,
    boundary,
    weights,
    order,
    60,
    1e-5
  );
  return {
    cells: final.diagram.cells,
    state: { sites, weights: final.weights },
  };
}

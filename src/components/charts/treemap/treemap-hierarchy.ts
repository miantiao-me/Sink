import type { SunburstNode } from "../sunburst-data";
import { at } from "./treemap-geometry";

/**
 * One node of the data. The same shape as the sunburst's, so one data set
 * draws either chart. Parents add up their children; only leaves need a value.
 */
export type TreemapNode = SunburstNode;

/** A node of the data with its place in the tree. */
export interface TreemapItem {
  /** Path of names from the root, joined with " / ". */
  id: string;
  index: number;
  name: string;
  value: number;
  depth: number;
  /** Levels below this node; 0 for leaves. */
  height: number;
  parent: number;
  children: number[];
  /** Place among its siblings in the data, so colours survive sorting. */
  position: number;
  color?: string;
  fill?: string;
}

export interface Hierarchy {
  /** Parents before their children; the root comes first. */
  nodes: TreemapItem[];
  byId: Map<string, TreemapItem>;
}

const SEPARATOR = " / ";

function total(datum: TreemapNode): number {
  if (datum.children?.length) {
    return datum.children.reduce((sum, child) => sum + total(child), 0);
  }
  return Math.max(0, datum.value ?? 0);
}

/**
 * Flattens the data; nodes without a positive value are left out. `sort` puts
 * the largest siblings first, which gives the squarest cells.
 */
export function buildHierarchy(root: TreemapNode, sort = true): Hierarchy {
  const nodes: TreemapItem[] = [];
  const byId = new Map<string, TreemapItem>();
  const visit = (
    datum: TreemapNode,
    parent: TreemapItem | null,
    position: number
  ) => {
    const path = parent ? `${parent.id}${SEPARATOR}${datum.name}` : datum.name;
    // Two siblings may share a name; ids have to stay apart.
    let id = path;
    for (let copy = 2; byId.has(id); copy++) {
      id = `${path} (${copy})`;
    }
    const node: TreemapItem = {
      id,
      index: nodes.length,
      name: datum.name,
      value: total(datum),
      depth: parent ? parent.depth + 1 : 0,
      height: 0,
      parent: parent ? parent.index : -1,
      children: [],
      position,
      color: datum.color,
      fill: datum.fill,
    };
    nodes.push(node);
    byId.set(id, node);
    const children = (datum.children ?? [])
      .map((child, place) => ({ child, place, value: total(child) }))
      .filter(({ value }) => value > 0);
    if (sort) {
      children.sort((a, b) => b.value - a.value);
    }
    for (const { child, place } of children) {
      const built = visit(child, node, place);
      node.children.push(built.index);
      node.height = Math.max(node.height, built.height + 1);
    }
    return node;
  };
  visit(root, null, 0);
  return { nodes, byId };
}

/** Whether two trees would draw the same picture. */
export function sameHierarchy(a: Hierarchy, b: Hierarchy): boolean {
  return (
    a.nodes.length === b.nodes.length &&
    a.nodes.every((node, i) => {
      const other = at(b.nodes, i);
      return (
        node.id === other.id &&
        node.value === other.value &&
        node.color === other.color &&
        node.fill === other.fill
      );
    })
  );
}

/** Node indexes from the root down to `node`, both included. */
export function pathTo(hierarchy: Hierarchy, node: TreemapItem): number[] {
  const path: number[] = [];
  let current: TreemapItem | undefined = node;
  while (current) {
    path.unshift(current.index);
    current = hierarchy.nodes[current.parent];
  }
  return path;
}

export function isWithin(
  hierarchy: Hierarchy,
  index: number,
  ancestor: number
): boolean {
  let current = index;
  while (current > ancestor) {
    current = at(hierarchy.nodes, current).parent;
  }
  return current === ancestor;
}

/** The child of the focused node that contains `index`. */
export function branchOf(hierarchy: Hierarchy, focus: number, index: number) {
  let current = index;
  while (current > 0 && at(hierarchy.nodes, current).parent !== focus) {
    current = at(hierarchy.nodes, current).parent;
  }
  return current;
}

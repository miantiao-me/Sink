"use client";

import { m, useSpring, useTransform } from "motion/react";
import { memo, type RefObject, useEffect, useRef } from "react";
import { polarToCartesian } from "./arc-geometry";
import { arcPath } from "./arc-path";
import { useParticleMark } from "./particle-reveal/context";
import { arcProgressAt } from "./particle-reveal/geometry";
import { usePieHover, usePieStable } from "./pie-context";
import { useEnterComplete } from "./use-enter-complete";
import { useMountProgress } from "./use-mount-progress";
import { useValueMorph } from "./use-value-morph";

// Calculate the translation offset for a slice to "pop out" along its radial axis
function getSliceOffset(
  startAngle: number,
  endAngle: number,
  distance: number
): { x: number; y: number } {
  // Calculate the midpoint angle of the slice
  const midAngle = (startAngle + endAngle) / 2;
  // In d3-shape, 0 radians is at 12 o'clock, angles increase clockwise
  // So the outward direction is: x = sin(angle), y = -cos(angle)
  return {
    x: Math.sin(midAngle) * distance,
    y: -Math.cos(midAngle) * distance,
  };
}

// Every `m.path` below uses `initial={false}`: Motion can't read `opacity`
// or `d` back from an SVG path, so without it the first frame animates from
// `undefined` (console warning + an invalid `d="undefined"` attribute).

/** Hover effect types */
export type PieSliceHoverEffect = "translate" | "grow" | "none";

export interface PieSliceProps {
  /** Index of the slice in the data array */
  index: number;
  /** Optional color override - falls back to data color or palette */
  color?: string;
  /** Optional fill override for patterns/gradients (e.g., "url(#patternId)") */
  fill?: string;
  /** Animate the slice on mount. Default: true */
  animate?: boolean;
  /** Show glow effect on hover. Default: false */
  showGlow?: boolean;
  /**
   * Hover effect type. Default: "translate"
   * - "translate": Slice moves outward along its radial axis
   * - "grow": Slice extends its outer radius (gets longer)
   * - "none": No hover animation
   */
  hoverEffect?: PieSliceHoverEffect;
  /** Distance in pixels for hover effect (translate distance or grow amount). Defaults to PieChart's hoverOffset */
  hoverOffset?: number;
  /** Additional CSS class */
  className?: string;
}

/** Box around an annular sector centred on the origin, before padding. */
function sectorBounds(
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number
): [number, number, number, number] {
  const from = Math.min(startAngle, endAngle);
  const to = Math.max(startAngle, endAngle);
  // The arc is widest at its ends and wherever it crosses an axis.
  const angles = [from, to];
  const quarter = Math.PI / 2;
  for (let k = Math.ceil(from / quarter); k * quarter < to; k++) {
    angles.push(k * quarter);
  }
  const points = angles.flatMap((angle) => [
    polarToCartesian(angle, innerRadius),
    polarToCartesian(angle, outerRadius),
  ]);
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

interface SliceGeometry {
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
  cornerRadius: number;
  padAngle: number;
}

/** Entry progress at which the sweeping slice first covers a point. */
function sliceProgressAt(x: number, y: number, slice: SliceGeometry): number {
  const { innerRadius, outerRadius, startAngle, endAngle, padAngle } = slice;
  const span = Math.abs(endAngle - startAngle);
  if (span <= 0) {
    return 0;
  }
  // Padding insets the moving edge too, by the same distance at every radius
  // (d3's default `padRadius`), so it trails the unpadded angle.
  const inset =
    Math.hypot(innerRadius, outerRadius) * Math.sin(Math.abs(padAngle) / 2);
  const trail = Math.asin(Math.min(1, inset / Math.max(Math.hypot(x, y), 1)));
  return Math.min(1, arcProgressAt(x, y, startAngle, endAngle) + trail / span);
}

/**
 * Drives the slice's entry. Inside `<ParticleReveal>` the sweep waits while
 * the slice forms out of particles; see `useParticleMark`.
 */
function useSliceEnter({
  color,
  fill,
  frameRef,
  index,
  ...slice
}: SliceGeometry & {
  color: string;
  fill: string;
  frameRef: RefObject<SVGGElement | null>;
  index: number;
}) {
  const { animationKey, enterStaggerScale, enterTransition } = usePieStable();
  const animationDelay = (0.1 + index * 0.08) * enterStaggerScale;
  const enteredRef = useRef(false);
  const { innerRadius, outerRadius, startAngle, endAngle } = slice;

  const particleLead = useParticleMark({
    kind: "pie",
    enabled: true,
    delay: animationDelay,
    transition: enterTransition,
    replayKey: animationKey,
    spec: () =>
      // A settled slice stays put when the motion settings change.
      enteredRef.current
        ? null
        : {
            frame: frameRef.current,
            path: arcPath(
              innerRadius,
              outerRadius,
              startAngle,
              endAngle,
              slice.cornerRadius,
              slice.padAngle
            ),
            bounds: sectorBounds(
              innerRadius,
              outerRadius,
              startAngle,
              endAngle
            ),
            // Particles can't sample a gradient or pattern: use the slice's color.
            color: fill.startsWith("url(") ? color : fill,
            progressAt: (x, y) => sliceProgressAt(x, y, slice),
            flow: {
              type: "polar",
              center: [0, 0],
              direction: endAngle >= startAngle ? 1 : -1,
            },
          },
  });

  const mountProgress = useMountProgress(
    enterTransition,
    animationDelay + particleLead,
    animationKey
  );
  const enterComplete = useEnterComplete(mountProgress);
  useEffect(() => {
    enteredRef.current = enterComplete;
  }, [enterComplete]);

  return {
    enterComplete,
    formsFromParticles: particleLead > 0,
    mountProgress,
  };
}

/**
 * Whether the sweep is far enough along to draw. A counter-clockwise slice
 * (`endAngle < startAngle`) normally appears once its entry ends; behind
 * particles it has to sweep, or they would fade to nothing first.
 */
function hasSweptArea(
  startAngle: number,
  currentEndAngle: number,
  formsFromParticles: boolean
): boolean {
  const swept = currentEndAngle - startAngle;
  return (formsFromParticles ? Math.abs(swept) : swept) > 0.01;
}

interface AnimatedSliceTranslateProps {
  frameRef: RefObject<SVGGElement | null>;
  index: number;
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
  cornerRadius: number;
  padAngle: number;
  fill: string;
  color: string;
  isHovered: boolean;
  isFaded: boolean;
  animationKey: number;
  showGlow: boolean;
  hoverOffset: number;
}

function AnimatedSliceTranslate({
  index,
  innerRadius,
  outerRadius,
  startAngle,
  endAngle,
  cornerRadius,
  padAngle,
  fill,
  color,
  isHovered,
  isFaded,
  animationKey,
  showGlow,
  hoverOffset,
  frameRef,
}: AnimatedSliceTranslateProps) {
  const { enterComplete, formsFromParticles, mountProgress } = useSliceEnter({
    color,
    cornerRadius,
    endAngle,
    fill,
    frameRef,
    index,
    innerRadius,
    outerRadius,
    padAngle,
    startAngle,
  });

  const animatedPath = useTransform(mountProgress, (mount) => {
    const currentEndAngle = startAngle + (endAngle - startAngle) * mount;
    if (!hasSweptArea(startAngle, currentEndAngle, formsFromParticles)) {
      return "";
    }
    return arcPath(
      innerRadius,
      outerRadius,
      startAngle,
      currentEndAngle,
      cornerRadius,
      padAngle
    );
  });

  // After the reveal, new data tweens the slice's angles and radii (static
  // `d` again once it settles).
  const morph = useValueMorph(
    [startAngle, endAngle, innerRadius, outerRadius],
    {
      enabled: enterComplete,
    }
  );
  const morphPath = useTransform(morph.values, ([start, end, inner, outer]) =>
    arcPath(
      inner ?? innerRadius,
      outer ?? outerRadius,
      start ?? startAngle,
      end ?? endAngle,
      cornerRadius,
      padAngle
    )
  );

  const offset = getSliceOffset(startAngle, endAngle, hoverOffset);
  const glowColor = color;
  const hitboxPath = arcPath(
    innerRadius,
    outerRadius,
    startAngle,
    endAngle,
    cornerRadius,
    padAngle
  );

  if (enterComplete) {
    const shouldTranslate = isHovered;
    return (
      <m.path
        animate={{
          opacity: isFaded ? 0.4 : 1,
          x: shouldTranslate ? offset.x : 0,
          y: shouldTranslate ? offset.y : 0,
        }}
        d={morph.morphing ? morphPath : hitboxPath}
        fill={fill}
        initial={false}
        // Remount between a Motion-value `d` and a static one; swapping on a
        // live element writes the value object into the attribute.
        key={morph.morphing ? "morph" : "rest"}
        pointerEvents="none"
        style={{
          filter:
            showGlow && isHovered
              ? `drop-shadow(0 0 12px ${glowColor})`
              : "none",
        }}
        transition={{
          opacity: { duration: 0.15 },
          x: { type: "spring", stiffness: 400, damping: 25 },
          y: { type: "spring", stiffness: 400, damping: 25 },
        }}
      />
    );
  }

  return (
    <m.path
      animate={{
        opacity: isFaded ? 0.4 : 1,
        x: isHovered ? offset.x : 0,
        y: isHovered ? offset.y : 0,
      }}
      d={animatedPath}
      fill={fill}
      initial={false}
      key={`slice-${animationKey}-${index}`}
      pointerEvents="none"
      style={{
        filter:
          showGlow && isHovered ? `drop-shadow(0 0 12px ${glowColor})` : "none",
      }}
      transition={{
        opacity: { duration: 0.15 },
        x: { type: "spring", stiffness: 400, damping: 25 },
        y: { type: "spring", stiffness: 400, damping: 25 },
      }}
    />
  );
}

interface AnimatedSliceGrowProps {
  frameRef: RefObject<SVGGElement | null>;
  index: number;
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
  cornerRadius: number;
  padAngle: number;
  fill: string;
  color: string;
  isHovered: boolean;
  isFaded: boolean;
  animationKey: number;
  showGlow: boolean;
  hoverOffset: number;
}

function AnimatedSliceGrow({
  index,
  innerRadius,
  outerRadius,
  startAngle,
  endAngle,
  cornerRadius,
  padAngle,
  fill,
  color,
  isHovered,
  isFaded,
  animationKey,
  showGlow,
  hoverOffset,
  frameRef,
}: AnimatedSliceGrowProps) {
  const { enterComplete, formsFromParticles, mountProgress } = useSliceEnter({
    color,
    cornerRadius,
    endAngle,
    fill,
    frameRef,
    index,
    innerRadius,
    outerRadius,
    padAngle,
    startAngle,
  });

  const growSpring = useSpring(outerRadius, {
    stiffness: 400,
    damping: 25,
  });

  useEffect(() => {
    growSpring.set(isHovered ? outerRadius + hoverOffset : outerRadius);
  }, [isHovered, hoverOffset, outerRadius, growSpring]);

  const animatedPath = useTransform(
    [mountProgress, growSpring],
    ([mount, currentOuterRadius]) => {
      const currentEndAngle =
        startAngle + (endAngle - startAngle) * (mount as number);
      if (!hasSweptArea(startAngle, currentEndAngle, formsFromParticles)) {
        return "";
      }
      return arcPath(
        innerRadius,
        currentOuterRadius as number,
        startAngle,
        currentEndAngle,
        cornerRadius,
        padAngle
      );
    }
  );

  const glowColor = color;
  const grownOuterRadius = isHovered ? outerRadius + hoverOffset : outerRadius;
  const grownPath = arcPath(
    innerRadius,
    grownOuterRadius,
    startAngle,
    endAngle,
    cornerRadius,
    padAngle
  );

  if (enterComplete) {
    return (
      <m.path
        animate={{
          opacity: isFaded ? 0.4 : 1,
          d: grownPath,
        }}
        d={grownPath}
        fill={fill}
        initial={false}
        pointerEvents="none"
        style={{
          filter:
            showGlow && isHovered
              ? `drop-shadow(0 0 12px ${glowColor})`
              : "none",
        }}
        transition={{
          opacity: { duration: 0.15 },
          d: { type: "spring", stiffness: 400, damping: 25 },
        }}
      />
    );
  }

  return (
    <m.path
      animate={{
        opacity: isFaded ? 0.4 : 1,
      }}
      d={animatedPath}
      fill={fill}
      initial={false}
      key={`slice-${animationKey}-${index}`}
      pointerEvents="none"
      style={{
        filter:
          showGlow && isHovered ? `drop-shadow(0 0 12px ${glowColor})` : "none",
      }}
      transition={{
        opacity: { duration: 0.15 },
      }}
    />
  );
}

export const PieSlice = memo(function PieSlice({
  index,
  color: colorProp,
  fill: fillProp,
  animate = true,
  showGlow = false,
  hoverEffect = "translate",
  hoverOffset: hoverOffsetProp,
}: PieSliceProps) {
  const {
    arcs,
    innerRadius,
    outerRadius,
    cornerRadius,
    hoverOffset: contextHoverOffset,
    animationKey,
    geometryScrubbing,
    scrubSlicePaths,
    getColor,
    getFill,
  } = usePieStable();
  const { hoveredIndex, setHoveredIndex } = usePieHover();
  const frameRef = useRef<SVGGElement>(null);

  // Use prop if provided, otherwise use context value
  const hoverOffset = hoverOffsetProp ?? contextHoverOffset;

  const arcData = arcs[index];
  if (!arcData) {
    return null;
  }

  const color = colorProp || getColor(index);
  const fill = fillProp || getFill(index);

  if (geometryScrubbing) {
    const scrubPath = scrubSlicePaths?.[index];
    if (!scrubPath) {
      return null;
    }
    return <path d={scrubPath} fill={fill} pointerEvents="none" />;
  }

  const isHovered = hoveredIndex === index;
  const isFaded = hoveredIndex !== null && hoveredIndex !== index;

  // Calculate values for non-animated/static paths
  const offset = getSliceOffset(
    arcData.startAngle,
    arcData.endAngle,
    hoverOffset
  );

  // Generate the static hitbox path (always uses base outer radius)
  const hitboxPath = arcPath(
    innerRadius,
    outerRadius,
    arcData.startAngle,
    arcData.endAngle,
    cornerRadius,
    arcData.padAngle
  );

  // Generate the visible path for grow effect
  const grownOuterRadius = isHovered ? outerRadius + hoverOffset : outerRadius;
  const grownPath = arcPath(
    innerRadius,
    grownOuterRadius,
    arcData.startAngle,
    arcData.endAngle,
    cornerRadius,
    arcData.padAngle
  );

  // Render animated slice based on effect type
  const renderAnimatedSlice = () => {
    if (hoverEffect === "grow") {
      return (
        <AnimatedSliceGrow
          animationKey={animationKey}
          color={color}
          cornerRadius={cornerRadius}
          endAngle={arcData.endAngle}
          fill={fill}
          frameRef={frameRef}
          hoverOffset={hoverOffset}
          index={index}
          innerRadius={innerRadius}
          isFaded={isFaded}
          isHovered={isHovered}
          outerRadius={outerRadius}
          padAngle={arcData.padAngle}
          showGlow={showGlow}
          startAngle={arcData.startAngle}
        />
      );
    }

    // Default: translate effect (also covers "none" with hoverOffset=0)
    return (
      <AnimatedSliceTranslate
        animationKey={animationKey}
        color={color}
        cornerRadius={cornerRadius}
        endAngle={arcData.endAngle}
        fill={fill}
        frameRef={frameRef}
        hoverOffset={hoverEffect === "none" ? 0 : hoverOffset}
        index={index}
        innerRadius={innerRadius}
        isFaded={isFaded}
        isHovered={isHovered}
        outerRadius={outerRadius}
        padAngle={arcData.padAngle}
        showGlow={showGlow}
        startAngle={arcData.startAngle}
      />
    );
  };

  // Render static (non-animated) slice
  const renderStaticSlice = () => {
    if (hoverEffect === "grow") {
      return (
        <m.path
          animate={{
            opacity: isFaded ? 0.4 : 1,
            d: grownPath,
          }}
          d={hitboxPath}
          fill={fill}
          initial={false}
          pointerEvents="none"
          style={{
            filter:
              showGlow && isHovered ? `drop-shadow(0 0 12px ${color})` : "none",
          }}
          transition={{
            opacity: { duration: 0.15 },
            d: { type: "spring", stiffness: 400, damping: 25 },
          }}
        />
      );
    }

    // Default: translate effect
    const shouldTranslate = hoverEffect !== "none" && isHovered;
    const translateX = shouldTranslate ? offset.x : 0;
    const translateY = shouldTranslate ? offset.y : 0;

    return (
      <m.path
        animate={{
          opacity: isFaded ? 0.4 : 1,
          x: translateX,
          y: translateY,
        }}
        d={hitboxPath}
        fill={fill}
        initial={false}
        pointerEvents="none"
        style={{
          filter:
            showGlow && isHovered ? `drop-shadow(0 0 12px ${color})` : "none",
        }}
        transition={{
          opacity: { duration: 0.15 },
          x: { type: "spring", stiffness: 400, damping: 25 },
          y: { type: "spring", stiffness: 400, damping: 25 },
        }}
      />
    );
  };

  return (
    <g ref={frameRef} style={{ cursor: "pointer" }}>
      {/* Invisible hitbox - stays in place, handles hover events */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG path used as hover hitbox for visualization */}
      <path
        d={hitboxPath}
        fill="transparent"
        onMouseEnter={() => setHoveredIndex(index)}
        onMouseLeave={() => setHoveredIndex(null)}
      />

      {/* Visible slice - animates based on hover effect, no pointer events */}
      {animate ? renderAnimatedSlice() : renderStaticSlice()}
    </g>
  );
});

PieSlice.displayName = "PieSlice";

export default PieSlice;

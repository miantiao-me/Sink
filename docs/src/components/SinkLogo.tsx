import { useId } from 'react'

const FULL_SILHOUETTE =
  'M 563 203 Q 577 186 574 209 L 528 484 L 705 484 Q 728 484 714 502 L 461 821 Q 447 838 450 815 L 496 540 L 319 540 Q 296 540 310 522 Z'
const UPPER_FACET = 'M 564 202 Q 577 187 574 208 L 528 484 L 496 540 L 318 540 Q 296 540 310 523 Z'
const LOWER_FACET = 'M 460 822 Q 447 837 450 816 L 496 540 L 528 484 L 706 484 Q 728 484 714 501 Z'
const CENTER_BRIDGE = 'M 304 540 L 528 484 L 720 484 L 496 540 Z'

export function SinkLogo({ size = 22 }: { size?: number }) {
  const uid = useId().replace(/:/g, '')

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <clipPath id={`docs-sink-bg-${uid}`}>
          <rect x="0" y="0" width="1024" height="1024" rx="230" ry="230" />
        </clipPath>
        <clipPath id={`docs-sink-bolt-${uid}`}>
          <path d={FULL_SILHOUETTE} />
        </clipPath>
        <linearGradient
          id={`docs-sink-base-${uid}`}
          x1="512"
          y1="0"
          x2="512"
          y2="1024"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1B1B20" />
          <stop offset="44%" stopColor="#0E0E12" />
          <stop offset="100%" stopColor="#060608" />
        </linearGradient>
        <radialGradient
          id={`docs-sink-top-${uid}`}
          cx="460"
          cy="170"
          r="680"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.11" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <radialGradient
          id={`docs-sink-aura-${uid}`}
          cx="512"
          cy="540"
          r="420"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#6366F1" stopOpacity="0.16" />
          <stop offset="56%" stopColor="#6366F1" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={`docs-sink-rim-${uid}`}
          x1="512"
          y1="0"
          x2="512"
          y2="1024"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
          <stop offset="36%" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient
          id={`docs-sink-up-${uid}`}
          x1="340"
          y1="210"
          x2="560"
          y2="555"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="58%" stopColor="#E6E6EA" />
          <stop offset="100%" stopColor="#A3A3AD" />
        </linearGradient>
        <linearGradient
          id={`docs-sink-lo-${uid}`}
          x1="470"
          y1="484"
          x2="640"
          y2="824"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#D6D6DC" />
          <stop offset="48%" stopColor="#9E9EA8" />
          <stop offset="100%" stopColor="#686873" />
        </linearGradient>
        <linearGradient
          id={`docs-sink-core-${uid}`}
          x1="310"
          y1="538"
          x2="714"
          y2="486"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="32%" stopColor="#FFFFFF" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="68%" stopColor="#E4E4E7" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#E4E4E7" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#docs-sink-bg-${uid})`}>
        <rect x="0" y="0" width="1024" height="1024" fill={`url(#docs-sink-base-${uid})`} />
        <rect x="0" y="0" width="1024" height="1024" fill={`url(#docs-sink-top-${uid})`} />
        <rect x="0" y="0" width="1024" height="1024" fill={`url(#docs-sink-aura-${uid})`} />
        <g transform="translate(512 512) scale(1.1) translate(-512 -512)">
          <g clipPath={`url(#docs-sink-bolt-${uid})`}>
            <path d={LOWER_FACET} fill={`url(#docs-sink-lo-${uid})`} />
            <path d={UPPER_FACET} fill={`url(#docs-sink-up-${uid})`} />
            <path d={CENTER_BRIDGE} fill={`url(#docs-sink-core-${uid})`} />
          </g>
          <path d={FULL_SILHOUETTE} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" />
        </g>
        <rect
          x="12"
          y="12"
          width="1000"
          height="1000"
          rx="218"
          ry="218"
          stroke={`url(#docs-sink-rim-${uid})`}
          strokeWidth="20"
        />
      </g>
    </svg>
  )
}

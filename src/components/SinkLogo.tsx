import { useId } from 'react'

// Point-symmetric faceted Sink lightning mark (1024x1024 viewBox, explicit absolute M/L/Q/Z paths).
const FULL_SILHOUETTE =
  'M 563 203 Q 577 186 574 209 L 528 484 L 705 484 Q 728 484 714 502 L 461 821 Q 447 838 450 815 L 496 540 L 319 540 Q 296 540 310 522 Z'
const UPPER_FACET = 'M 564 202 Q 577 187 574 208 L 528 484 L 496 540 L 318 540 Q 296 540 310 523 Z'
const LOWER_FACET = 'M 460 822 Q 447 837 450 816 L 496 540 L 528 484 L 706 484 Q 728 484 714 501 Z'
const CENTER_BRIDGE = 'M 304 540 L 528 484 L 720 484 L 496 540 Z'

export interface SinkLogoProps {
  /** `badge` renders the sculpted obsidian squircle emblem; `mark` renders the bare bolt. */
  variant?: 'badge' | 'mark'
  size?: number
  className?: string
  title?: string
}

export function SinkLogo({ variant = 'badge', size = 28, className, title }: SinkLogoProps) {
  const uid = useId().replace(/:/g, '')
  const svgClassName = className ? `shrink-0 ${className}` : 'shrink-0'

  if (variant === 'mark') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 1024 1024"
        fill="none"
        aria-hidden={title ? undefined : true}
        role={title ? 'img' : undefined}
        className={svgClassName}
      >
        {title ? <title>{title}</title> : null}
        <defs>
          <clipPath id={`sink-m-clip-${uid}`}>
            <path d={FULL_SILHOUETTE} />
          </clipPath>
          <linearGradient
            id={`sink-m-up-${uid}`}
            x1="340"
            y1="210"
            x2="560"
            y2="555"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
            <stop offset="65%" stopColor="currentColor" stopOpacity="0.82" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.58" />
          </linearGradient>
          <linearGradient
            id={`sink-m-lo-${uid}`}
            x1="470"
            y1="484"
            x2="640"
            y2="824"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.78" />
            <stop offset="55%" stopColor="currentColor" stopOpacity="0.52" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.34" />
          </linearGradient>
        </defs>
        <g clipPath={`url(#sink-m-clip-${uid})`}>
          <path d={LOWER_FACET} fill={`url(#sink-m-lo-${uid})`} />
          <path d={UPPER_FACET} fill={`url(#sink-m-up-${uid})`} />
          <path d={CENTER_BRIDGE} fill="currentColor" fillOpacity="0.92" />
        </g>
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      className={svgClassName}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <clipPath id={`sink-b-bg-${uid}`}>
          <rect x="0" y="0" width="1024" height="1024" rx="230" ry="230" />
        </clipPath>
        <clipPath id={`sink-b-bolt-${uid}`}>
          <path d={FULL_SILHOUETTE} />
        </clipPath>
        <linearGradient
          id={`sink-b-base-${uid}`}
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
          id={`sink-b-top-${uid}`}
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
          id={`sink-b-aura-${uid}`}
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
          id={`sink-b-rim-${uid}`}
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
          id={`sink-b-up-${uid}`}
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
          id={`sink-b-lo-${uid}`}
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
          id={`sink-b-core-${uid}`}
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
      <g clipPath={`url(#sink-b-bg-${uid})`}>
        <rect x="0" y="0" width="1024" height="1024" fill={`url(#sink-b-base-${uid})`} />
        <rect x="0" y="0" width="1024" height="1024" fill={`url(#sink-b-top-${uid})`} />
        <rect x="0" y="0" width="1024" height="1024" fill={`url(#sink-b-aura-${uid})`} />
        <g transform="translate(512 512) scale(1.1) translate(-512 -512)">
          <g clipPath={`url(#sink-b-bolt-${uid})`}>
            <path d={LOWER_FACET} fill={`url(#sink-b-lo-${uid})`} />
            <path d={UPPER_FACET} fill={`url(#sink-b-up-${uid})`} />
            <path d={CENTER_BRIDGE} fill={`url(#sink-b-core-${uid})`} />
            <path
              d="M 528 484 L 496 540"
              stroke="rgba(255,255,255,0.62)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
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
          stroke={`url(#sink-b-rim-${uid})`}
          strokeWidth="20"
        />
      </g>
    </svg>
  )
}

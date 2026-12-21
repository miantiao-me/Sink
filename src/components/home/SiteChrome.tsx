import { cn } from '@/lib/utils'

/** Shared container for marketing header, homepage sections, and footer so rails align pixel-for-pixel. */
export const siteContainerClassName = 'mx-auto w-full max-w-5xl px-4 sm:px-6'

const rivetBefore =
  'before:hidden sm:before:block before:absolute before:left-[12px] before:z-1 before:-ml-[4px] before:size-2 before:rounded-[2px] before:border before:border-border before:bg-popover before:bg-clip-padding before:shadow-xs/5 dark:before:bg-clip-border'
const rivetAfter =
  'after:hidden sm:after:block after:absolute after:right-[12px] after:z-1 after:-mr-[4px] after:size-2 after:rounded-[2px] after:border after:border-border after:bg-popover before:bg-clip-padding after:shadow-xs/5 dark:after:bg-clip-border'

const siteRailsClassName =
  'before:pointer-events-none before:hidden sm:before:block before:absolute before:inset-y-0 before:left-3 before:w-px before:bg-border/75 after:pointer-events-none after:hidden sm:after:block after:absolute after:inset-y-0 after:right-3 after:w-px after:bg-border/75'

/** Vertical architectural rails drawn along the outer edges of the site container. */
export function SiteEdgeLines() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        siteContainerClassName,
        siteRailsClassName,
        'pointer-events-none absolute inset-0 z-10',
      )}
    />
  )
}

/** Small square rivets where the sticky header's bottom hairline meets the vertical rails. */
export function SiteHeaderRivets() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        siteContainerClassName,
        'pointer-events-none absolute inset-x-0 bottom-0 z-30 h-0',
        rivetBefore,
        rivetAfter,
        'before:top-[-4px] after:top-[-4px]',
      )}
    />
  )
}

/** Full-bleed horizontal hairline with corner rivets at the container rails. */
export function SiteDivider({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('relative h-px w-full bg-border/75', className)}>
      <div
        className={cn(
          siteContainerClassName,
          'pointer-events-none absolute inset-x-0 top-0 z-20',
          rivetBefore,
          rivetAfter,
          'before:top-[-3.5px] after:top-[-3.5px]',
        )}
      />
    </div>
  )
}

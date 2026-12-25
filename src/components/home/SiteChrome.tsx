import { cn } from '@/lib/utils'

/** Shared container for marketing header, homepage sections, and footer so rails align pixel-for-pixel. */
export const siteContainerClassName = 'mx-auto w-full max-w-6xl sm:w-[calc(100%-1.5rem)]'
export const siteInsetClassName = `${siteContainerClassName} px-6`

const rivetBefore =
  'before:hidden sm:before:block before:absolute before:left-0 before:z-1 before:-ml-1 before:size-2 before:rounded-xs before:border before:border-border before:bg-popover before:bg-clip-padding before:shadow-xs/5 dark:before:bg-clip-border'
const rivetAfter =
  'after:hidden sm:after:block after:absolute after:right-0 after:z-1 after:-mr-1 after:size-2 after:rounded-xs after:border after:border-border after:bg-popover after:bg-clip-padding after:shadow-xs/5 dark:after:bg-clip-border'

/** Vertical architectural rails drawn along the outer edges of the site container. */
export function SiteEdgeLines() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        siteContainerClassName,
        'pointer-events-none absolute inset-0 z-10 hidden border-x border-border/75 sm:block',
      )}
    />
  )
}

/** Full-bleed horizontal hairline with corner rivets at the container rails. */
export function SiteDivider() {
  return (
    <div aria-hidden="true" className="relative h-px w-full bg-border/75">
      <div
        className={cn(
          siteContainerClassName,
          'pointer-events-none absolute inset-x-0 top-1/2 z-20',
          rivetBefore,
          rivetAfter,
          'before:-top-1 after:-top-1',
        )}
      />
    </div>
  )
}

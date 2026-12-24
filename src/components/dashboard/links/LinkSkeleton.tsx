import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function LinkSkeleton({ tagged = false }: { tagged?: boolean }) {
  return (
    <Card size="sm" className="relative isolate h-full min-w-0" aria-hidden="true">
      <CardContent className="flex h-full min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-h-10 min-w-0 items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-0">
            <Skeleton className="size-10 rounded-md sm:size-9" />
            <Skeleton className="size-10 rounded-md sm:size-9" />
            <Skeleton className="size-10 rounded-md sm:size-9" />
            <Skeleton className="hidden size-9 rounded-md sm:block" />
          </div>
        </div>

        <Skeleton className="h-5 w-3/4" />

        <div className="mt-auto flex flex-col gap-3">
          {tagged && <Skeleton className="h-5 w-20 rounded-full" />}
          <div className="flex h-5 min-w-0 items-center gap-2">
            <Skeleton className="h-5 w-28 shrink-0 rounded-full bg-secondary" />
            <Skeleton className="ml-auto h-4 w-20 shrink-0" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

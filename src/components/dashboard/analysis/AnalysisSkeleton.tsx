import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function AnalysisSkeleton() {
  return (
    // On narrow screens the optional OG preview stacks above analytics.
    <div className="hidden space-y-6 lg:block" aria-hidden="true">
      <div className="flex h-10 items-center">
        <Skeleton className="h-6 w-56 max-w-2/3" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3 sm:gap-3 lg:gap-4">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} size="sm">
            <CardHeader className="flex flex-row items-center gap-1.5">
              <Skeleton className="size-4 rounded-md" />
              <Skeleton className="h-5 w-20" />
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Skeleton className="h-8 w-20" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <div className="mb-6 flex items-center">
          <Skeleton className="h-9 w-44 rounded-md" />
        </div>
        <Card>
          <CardContent>
            <Skeleton className="ml-auto h-5 w-48 max-w-full" />
            <Skeleton className="aspect-16/10 w-full sm:aspect-2/1 lg:aspect-4/1" />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

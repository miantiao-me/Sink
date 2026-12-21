import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function AnalysisSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="flex h-10 items-center">
        <Skeleton className="h-6 w-56 max-w-2/3" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3 sm:gap-3 lg:gap-4">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} size="sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="size-4 rounded-md" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-20" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <div className="mb-4 flex items-center">
          <Skeleton className="h-9 w-44 rounded-md" />
        </div>
        <Card>
          <CardContent>
            <Skeleton className="aspect-16/10 w-full sm:aspect-2/1 lg:aspect-4/1" />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

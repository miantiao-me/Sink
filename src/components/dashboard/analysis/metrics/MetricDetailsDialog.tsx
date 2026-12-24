import { Maximize } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Button } from '@/components/ui/button'
import { CardFooter } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { MetricItem } from '@/types'

import { MetricsList } from './MetricsList'

export function MetricFooterSkeleton() {
  return (
    <CardFooter className="h-9 justify-center" aria-hidden="true">
      <Skeleton className="h-4 w-16" />
    </CardFooter>
  )
}

export interface MetricDetailsDialogProps {
  title: string
  metrics: MetricItem[]
  type: string
}

export function MetricDetailsDialog({ title, metrics, type }: MetricDetailsDialogProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={setOpen}
      title={title}
      contentClass="md:max-w-2xl"
      trigger={
        <Button type="button" variant="link" className="w-full">
          <Maximize aria-hidden="true" className="mr-2 size-4" />
          {t('dashboard.details')}
        </Button>
      }
    >
      <MetricsList metrics={metrics} type={type} />
    </ResponsiveModal>
  )
}

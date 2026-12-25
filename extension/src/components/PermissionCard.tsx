import { ShieldAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Translator } from '~/lib/i18n'

interface PermissionCardProps {
  origin: string
  t: Translator
  onGrant: () => void
}

export function PermissionCard({ origin, t, onGrant }: PermissionCardProps) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShieldAlert className="size-4 text-warning-foreground" aria-hidden="true" />
          {t('popup.permission.title')}
        </CardTitle>
        <CardDescription className="text-xs wrap-anywhere">
          {t('popup.permission.desc', { origin })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" size="sm" className="w-full" onClick={onGrant}>
          {t('popup.permission.grant')}
        </Button>
      </CardContent>
    </Card>
  )
}

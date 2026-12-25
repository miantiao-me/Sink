import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { SinkLogo } from '@/components/SinkLogo'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { LoginForm } from './LoginForm'

export function LoginCard() {
  const { t } = useTranslation()

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <SinkLogo size={28} />
          <span className="text-xs font-medium text-muted-foreground">{APP_CONFIG.title}</span>
        </div>
        <CardTitle>
          <h1 className="text-lg font-semibold tracking-tight text-balance">{t('login.title')}</h1>
        </CardTitle>
        <CardDescription>{t('login.description')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <LoginForm />
      </CardContent>
    </Card>
  )
}

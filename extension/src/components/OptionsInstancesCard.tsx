import { Check, ExternalLink, LoaderCircle, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { parseConfiguredDomains } from '#shared/utils/domain'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { CompactSelectTrigger } from '~/components/ExtensionControls'
import { formatSinkError, verifyInstance } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { removeOriginPermission, requestOriginPermission } from '~/lib/permissions'
import {
  deleteInstanceProfile,
  type InstanceProfile,
  setActiveInstanceId,
  upsertInstanceProfile,
} from '~/lib/storage'
import { buildDashboardHomeUrl, getDisplayHost } from '~/lib/url'

import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'
import { InstanceForm } from './InstanceForm'

type InstanceEditorMode = { kind: 'idle' } | { kind: 'adding' } | { kind: 'editing'; id: string }

interface OptionsInstancesCardProps {
  ready: boolean
  instances: InstanceProfile[]
  activeInstance: InstanceProfile | null
  t: Translator
}

export function OptionsInstancesCard({
  ready,
  instances,
  activeInstance,
  t,
}: OptionsInstancesCardProps) {
  const [editorMode, setEditorMode] = useState<InstanceEditorMode>({ kind: 'idle' })
  const [testingId, setTestingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<InstanceProfile | null>(null)

  async function handleTestInstance(profile: InstanceProfile): Promise<void> {
    setTestingId(profile.id)
    try {
      const granted = await requestOriginPermission(profile.origin)
      if (!granted) {
        toast.error(t('options.form.permission_denied', { origin: profile.origin }))
        return
      }
      const { verify, config } = await verifyInstance(profile)
      await upsertInstanceProfile({ ...profile, cachedConfig: config, lastVerifiedAt: Date.now() })
      toast.success(t('options.instances.verified', { email: verify.userEmail }))
    } catch (error) {
      toast.error(formatSinkError(error, t))
    } finally {
      setTestingId(null)
    }
  }

  async function handleDeleteInstance(): Promise<void> {
    if (!deleteTarget) return
    try {
      const result = await deleteInstanceProfile(deleteTarget.id)
      if (result.removedOrigin && !result.remainingUseOrigin) {
        await removeOriginPermission(result.removedOrigin)
      }
    } catch (error) {
      toast.error(formatSinkError(error, t))
      throw error
    }
  }

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>{t('options.instances.title')}</CardTitle>
          <CardDescription className="max-[480px]:col-span-full max-[480px]:row-start-2">
            {t('options.instances.desc')}
          </CardDescription>
          {editorMode.kind === 'idle' ? (
            <CardAction className="max-[480px]:row-span-1">
              <Button
                type="button"
                disabled={!ready}
                size="sm"
                onClick={() => setEditorMode({ kind: 'adding' })}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {t('options.instances.add')}
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent className="gap-4" aria-busy={!ready}>
          {!ready && (
            <div className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:justify-between">
              <div className="flex flex-col gap-1">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-4 w-44" />
              </div>
              <div className="flex gap-2">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="size-6" />
                <Skeleton className="size-6" />
                <Skeleton className="size-6" />
              </div>
            </div>
          )}
          {ready && instances.length === 0 && editorMode.kind === 'idle' ? (
            <div className="rounded-lg border border-dashed border-border p-3">
              <p className="mb-4 text-sm text-muted-foreground">{t('options.instances.empty')}</p>
              <InstanceForm t={t} onSaved={() => toast.success(t('common.saved'))} />
            </div>
          ) : null}

          {instances.map((profile) => {
            const isActive = activeInstance?.id === profile.id
            const isEditing = editorMode.kind === 'editing' && editorMode.id === profile.id
            const domains = parseConfiguredDomains(profile.cachedConfig?.domains)

            if (isEditing) {
              return (
                <div key={profile.id} className="rounded-lg border border-border bg-muted/25 p-4">
                  <InstanceForm
                    initialValue={profile}
                    t={t}
                    onSaved={() => {
                      setEditorMode({ kind: 'idle' })
                      toast.success(t('common.saved'))
                    }}
                    onCancel={() => setEditorMode({ kind: 'idle' })}
                  />
                </div>
              )
            }

            return (
              <div
                key={profile.id}
                className="flex flex-col gap-3 rounded-lg border border-border p-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-sm font-medium">
                        {getDisplayHost(profile.origin)}
                      </span>
                      {isActive ? (
                        <Badge variant="default" className="text-[11px]">
                          {t('options.instances.active')}
                        </Badge>
                      ) : null}
                    </div>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {profile.origin}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          void setActiveInstanceId(profile.id)
                        }}
                      >
                        <Check className="size-3" aria-hidden="true" />
                        {t('options.instances.use')}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={testingId === profile.id}
                      onClick={() => {
                        void handleTestInstance(profile)
                      }}
                    >
                      {testingId === profile.id ? (
                        <LoaderCircle
                          className="size-3 motion-safe:animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <RefreshCw className="size-3" aria-hidden="true" />
                      )}
                      {t('options.instances.test')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('common.dashboard')}
                      onClick={() => {
                        void browser.tabs.create({ url: buildDashboardHomeUrl(profile.origin) })
                      }}
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('common.edit')}
                      onClick={() => setEditorMode({ kind: 'editing', id: profile.id })}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('common.delete')}
                      onClick={() => setDeleteTarget(profile)}
                    >
                      <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {domains.length > 0 ? (
                  <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-muted-foreground">
                      {t('options.form.default_domain')}
                    </span>
                    <Select
                      value={profile.defaultDomain || '__default__'}
                      onValueChange={(value) => {
                        void upsertInstanceProfile({
                          ...profile,
                          defaultDomain: !value || value === '__default__' ? undefined : value,
                        })
                      }}
                    >
                      <CompactSelectTrigger className="w-full min-w-0 font-mono sm:w-50">
                        <SelectValue>
                          <span className="truncate">
                            {profile.defaultDomain || t('common.none')}
                          </span>
                        </SelectValue>
                      </CompactSelectTrigger>
                      <SelectContent>
                        <SelectItem value="__default__">{t('common.none')}</SelectItem>
                        {domains.map((domain) => (
                          <SelectItem key={domain} value={domain}>
                            {domain}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>
            )
          })}

          {editorMode.kind === 'adding' ? (
            <div className="rounded-lg border border-border bg-muted/25 p-4">
              <InstanceForm
                t={t}
                onSaved={() => {
                  setEditorMode({ kind: 'idle' })
                  toast.success(t('common.saved'))
                }}
                onCancel={() => setEditorMode({ kind: 'idle' })}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? t('options.instances.delete_title', { name: getDisplayHost(deleteTarget.origin) })
            : ''
        }
        description={t('options.instances.delete_desc')}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('common.delete')}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        onConfirm={handleDeleteInstance}
      />
    </>
  )
}

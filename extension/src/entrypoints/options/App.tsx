import { ExtensionShell } from '~/components/ExtensionShell'
import { OptionsInstancesCard } from '~/components/OptionsInstancesCard'
import { OptionsPreferencesCard } from '~/components/OptionsPreferencesCard'
import { useExtensionStorage } from '~/hooks/useExtensionStorage'
import { useI18n } from '~/hooks/useI18n'

export function OptionsApp() {
  const { ready, instances, activeInstance, preferences } = useExtensionStorage()
  const { t } = useI18n(preferences.locale)

  return (
    <ExtensionShell preferences={preferences}>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-3 py-4 text-foreground sm:gap-6 sm:px-6 sm:py-8">
        <header className="flex items-center gap-3">
          <img src="/icon/96.png" alt="" className="size-9 shrink-0 dark:invert" />
          <div className="flex flex-col gap-0.5">
            <h1 className="font-heading text-lg font-semibold tracking-tight text-balance">
              {t('options.title')}
            </h1>
            <p className="text-sm text-pretty text-muted-foreground">{t('options.subtitle')}</p>
          </div>
        </header>

        <OptionsInstancesCard
          ready={ready}
          instances={instances}
          activeInstance={activeInstance}
          t={t}
        />

        <OptionsPreferencesCard preferences={preferences} t={t} />
      </div>
    </ExtensionShell>
  )
}

import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { LogOut, Pencil, Plus, QrCode, Server, Shield, Trash2 } from 'lucide-react-native'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'

import { ActionRow, BklitCard, Hairline, MONO_FONT, SectionLabel, useToast } from '@/components/ui'
import type { SavedInstance } from '@/lib/api/types'
import { getInstanceTitle } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useSession } from '@/lib/session/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

interface InstancesSectionProps {
  onPairInstance: (instance: SavedInstance) => void
}

export function InstancesSection({ onPairInstance }: InstancesSectionProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const { instances, activeInstance, switchInstance, removeInstance } = useSession()
  const toast = useToast()

  const confirmRemoveInstance = (inst: SavedInstance) => {
    const isLast = instances.length <= 1
    Alert.alert(
      isLast ? t('settings.disconnect_title') : t('settings.remove_instance_title'),
      isLast
        ? t('settings.disconnect_message', { host: inst.serverDisplay })
        : t('settings.remove_instance_message', { host: inst.serverDisplay }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: isLast ? t('common.disconnect') : t('common.remove'),
          style: 'destructive',
          onPress: async () => {
            await removeInstance(inst.id)
            if (isLast) {
              router.replace('/(auth)/connect')
            } else {
              toast.show(t('settings.removed_host', { host: inst.serverDisplay }))
            }
          },
        },
      ],
    )
  }

  return (
    <View>
      <SectionLabel>{t('settings.instances')}</SectionLabel>
      <BklitCard>
        {instances.map((inst) => {
          const isActive = inst.id === activeInstance?.id
          const displayTitle = getInstanceTitle(inst)
          const subParts = [
            displayTitle !== inst.serverDisplay ? inst.serverDisplay : null,
            inst.name && inst.name.trim() !== displayTitle ? inst.name : null,
            inst.verifiedUser ? t('settings.signed_in_as', { user: inst.verifiedUser }) : null,
          ].filter(Boolean)

          return (
            <View key={inst.id}>
              <Pressable
                onPress={async () => {
                  if (isActive) return
                  Haptics.selectionAsync().catch(() => {})
                  await switchInstance(inst.id)
                  toast.show(t('settings.switched_to', { host: inst.serverDisplay }))
                }}
                style={({ pressed }) => [
                  styles.instanceRow,
                  {
                    backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                  },
                ]}
              >
                <View style={[styles.instIcon, { backgroundColor: colors.surfaceMuted }]}>
                  <Server color={colors.fg} size={15} strokeWidth={2} />
                </View>

                <View style={styles.instBody}>
                  <View style={styles.instTitleRow}>
                    <View
                      style={[
                        styles.statusDot,
                        {
                          backgroundColor: isActive ? colors.positive : colors.subtle,
                        },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.instHost,
                        {
                          color: colors.fg,
                          fontWeight: isActive ? '700' : '500',
                        },
                      ]}
                    >
                      {displayTitle}
                    </Text>
                    {inst.isAdmin ? (
                      <View style={[styles.adminChip, { backgroundColor: colors.surfaceMuted }]}>
                        <Shield color={colors.muted} size={10} strokeWidth={2.2} />
                        <Text style={[styles.adminText, { color: colors.muted }]}>
                          {t('settings.admin')}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {subParts.length > 0 ? (
                    <Text numberOfLines={1} style={[styles.instMeta, { color: colors.muted }]}>
                      {subParts.join(' · ')}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.instActions}>
                  <Pressable
                    accessibilityLabel={t('settings.a11y_edit', {
                      name: displayTitle,
                    })}
                    hitSlop={6}
                    onPress={(e) => {
                      e.stopPropagation()
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
                      router.push({
                        pathname: '/add-instance',
                        params: { editId: inst.id },
                      })
                    }}
                    style={({ pressed }) => [
                      styles.instActionBtn,
                      {
                        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                      },
                    ]}
                  >
                    <Pencil color={colors.muted} size={15} strokeWidth={2} />
                  </Pressable>

                  <Pressable
                    accessibilityLabel={t('settings.a11y_pair', {
                      host: inst.serverDisplay,
                    })}
                    hitSlop={6}
                    onPress={(e) => {
                      e.stopPropagation()
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
                      onPairInstance(inst)
                    }}
                    style={({ pressed }) => [
                      styles.instActionBtn,
                      {
                        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                      },
                    ]}
                  >
                    <QrCode color={colors.muted} size={16} strokeWidth={2} />
                  </Pressable>

                  <Pressable
                    accessibilityLabel={
                      instances.length === 1
                        ? t('settings.a11y_disconnect', {
                            host: inst.serverDisplay,
                          })
                        : t('settings.a11y_remove', {
                            host: inst.serverDisplay,
                          })
                    }
                    hitSlop={6}
                    onPress={(e) => {
                      e.stopPropagation()
                      confirmRemoveInstance(inst)
                    }}
                    style={({ pressed }) => [
                      styles.instActionBtn,
                      {
                        backgroundColor: pressed ? colors.negativeBg : 'transparent',
                      },
                    ]}
                  >
                    {instances.length === 1 ? (
                      <LogOut color={colors.negative} size={16} strokeWidth={2} />
                    ) : (
                      <Trash2 color={colors.muted} size={16} strokeWidth={2} />
                    )}
                  </Pressable>
                </View>
              </Pressable>
              <Hairline />
            </View>
          )
        })}

        <ActionRow
          icon={<Plus color={colors.fg} size={15} strokeWidth={2.2} />}
          onPress={() => router.push('/add-instance')}
          showChevron
          title={t('settings.add_instance')}
        />
      </BklitCard>
    </View>
  )
}

const styles = StyleSheet.create({
  instanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: BKLIT_SPACING.cardPad,
    paddingRight: 8,
    paddingVertical: 12,
    minHeight: 58,
  },
  instIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instBody: {
    flex: 1,
    gap: 3,
  },
  instTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  instHost: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    flexShrink: 1,
  },
  adminChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  adminText: {
    fontSize: 10,
    fontWeight: '600',
  },
  instMeta: {
    fontSize: 12,
  },
  instActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  instActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

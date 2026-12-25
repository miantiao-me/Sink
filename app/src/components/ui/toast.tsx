import * as Haptics from 'expo-haptics'
import { AlertCircle, Check } from 'lucide-react-native'
import { AccessibilityInfo, Platform } from 'react-native'
import { toast, Toaster } from 'sonner-native'

import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS } from '@/lib/theme/tokens'

import { FEEDBACK_DURATION } from '../../../../shared/config/feedback'

const FEEDBACK_ID = 'feedback'

export function showToast(message: string, tone: 'default' | 'error' = 'default') {
  const error = tone === 'error'
  const duration = error ? FEEDBACK_DURATION.error : FEEDBACK_DURATION.success
  const feedback = error
    ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  feedback.catch(() => {})
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message)
  const show = (timeout: number) => {
    const notify = error ? toast.error : toast.success
    notify(message, {
      id: FEEDBACK_ID,
      duration: timeout,
      important: error,
      onPress: () => toast.dismiss(FEEDBACK_ID),
    })
  }
  if (Platform.OS === 'android') {
    void AccessibilityInfo.getRecommendedTimeoutMillis(duration).then(show, () => show(duration))
  } else show(duration)
}

export function AppToaster() {
  const { colors, scheme } = useAppTheme()
  return (
    <Toaster
      position="top-center"
      theme={scheme}
      visibleToasts={1}
      allowFontScaling
      icons={{
        success: <Check color={colors.toastFg} size={16} />,
        error: <AlertCircle color={colors.negative} size={16} />,
      }}
      toastOptions={{
        style: {
          alignSelf: 'center',
          maxWidth: '92%',
          backgroundColor: colors.toastBg,
          borderRadius: BKLIT_RADIUS.pill,
          paddingVertical: 11,
        },
        textContainerStyle: { flex: 0, flexShrink: 1 },
        titleStyle: { color: colors.toastFg, fontSize: 13 },
        toastContentStyle: { gap: 8 },
      }}
    />
  )
}

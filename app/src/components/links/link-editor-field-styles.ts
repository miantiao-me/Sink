import { StyleSheet } from 'react-native'

import { BKLIT_SPACING } from '@/lib/theme/tokens'

export const editorFieldStyles = StyleSheet.create({
  stackedField: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 8,
  },
  fieldLabel: {
    lineHeight: 16,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  placeholderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: BKLIT_SPACING.cardPad,
    height: 50,
  },
})

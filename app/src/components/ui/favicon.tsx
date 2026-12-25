import { Image } from 'expo-image'
import { Link2 } from 'lucide-react-native'
import { memo, useEffect, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { extractHost, resolveAssetURL } from '@/lib/formatters'
import { useSession } from '@/lib/session/provider'
import { useAppTheme } from '@/lib/theme/provider'

interface FaviconProps {
  url: string
  customFavicon?: string
  size?: number
  radius?: number
}

const MONOGRAM_TONES = [
  {
    lightBg: 'rgba(99, 102, 241, 0.12)',
    darkBg: 'rgba(99, 102, 241, 0.2)',
    fgLight: '#4f46e5',
    fgDark: '#a5b4fc',
  },
  {
    lightBg: 'rgba(16, 185, 129, 0.12)',
    darkBg: 'rgba(16, 185, 129, 0.2)',
    fgLight: '#059669',
    fgDark: '#6ee7b7',
  },
  {
    lightBg: 'rgba(249, 115, 22, 0.12)',
    darkBg: 'rgba(249, 115, 22, 0.2)',
    fgLight: '#ea580c',
    fgDark: '#fdba74',
  },
  {
    lightBg: 'rgba(236, 72, 153, 0.12)',
    darkBg: 'rgba(236, 72, 153, 0.2)',
    fgLight: '#db2777',
    fgDark: '#f9a8d4',
  },
  {
    lightBg: 'rgba(14, 165, 233, 0.12)',
    darkBg: 'rgba(14, 165, 233, 0.2)',
    fgLight: '#0284c7',
    fgDark: '#7dd3fc',
  },
  {
    lightBg: 'rgba(139, 92, 246, 0.12)',
    darkBg: 'rgba(139, 92, 246, 0.2)',
    fgLight: '#7c3aed',
    fgDark: '#c4b5fd',
  },
] as const

function hashHost(host: string): number {
  let h = 0
  for (let i = 0; i < host.length; i += 1) {
    h = (h * 31 + host.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

function hostInitial(host: string): string | null {
  const clean = host.replace(/^www\./i, '').trim()
  const ch = clean.charAt(0).toUpperCase()
  return /^[A-Z0-9]$/.test(ch) ? ch : null
}

export const Favicon = memo(function Favicon({
  url,
  customFavicon,
  size = 40,
  radius = 11,
}: FaviconProps) {
  const { colors, isDark } = useAppTheme()
  const { serverURL } = useSession()

  const host = useMemo(() => extractHost(url), [url])
  const candidates = useMemo(() => {
    const customUri = resolveAssetURL(serverURL, customFavicon)
    const proxyUri = host
      ? `https://favicon.domain.pizza/${encodeURIComponent(host)}?large=true`
      : null
    const hostUri = host ? `https://${host}/favicon.ico` : null
    const list: string[] = []
    if (customUri) list.push(customUri)
    if (proxyUri && proxyUri !== customUri) list.push(proxyUri)
    if (hostUri && hostUri !== customUri) list.push(hostUri)
    return list
  }, [customFavicon, host, serverURL])

  const candidatesKey = candidates.join('|')
  const [candidateIdx, setCandidateIdx] = useState(0)

  useEffect(() => {
    setCandidateIdx(0)
  }, [candidatesKey])

  const activeUri = candidates[candidateIdx] ?? null

  if (!activeUri) {
    const initial = hostInitial(host)
    if (initial) {
      const tone = MONOGRAM_TONES[hashHost(host) % MONOGRAM_TONES.length]
      return (
        <View
          style={[
            styles.fallback,
            {
              width: size,
              height: size,
              borderRadius: radius,
              backgroundColor: isDark ? tone.darkBg : tone.lightBg,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.monogram,
              {
                fontSize: Math.round(size * 0.42),
                color: isDark ? tone.fgDark : tone.fgLight,
              },
            ]}
          >
            {initial}
          </Text>
        </View>
      )
    }

    return (
      <View
        style={[
          styles.fallback,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
          },
        ]}
      >
        <Link2 color={colors.muted} size={Math.round(size * 0.44)} strokeWidth={1.9} />
      </View>
    )
  }

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
        },
      ]}
    >
      <Image
        cachePolicy="memory-disk"
        contentFit="contain"
        onError={() => setCandidateIdx((i) => i + 1)}
        recyclingKey={activeUri}
        source={{ uri: activeUri }}
        style={{
          width: Math.round(size * 0.66),
          height: Math.round(size * 0.66),
          borderRadius: Math.max(4, radius - 4),
        }}
        transition={80}
      />
    </View>
  )
})

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
  },
  monogram: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
})

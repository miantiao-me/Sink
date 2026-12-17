<script setup lang="ts">
import { Download } from '@lucide/vue'
import QRCodeStyling from 'qr-code-styling'

const props = withDefaults(defineProps<{
  data: string
  image?: string
}>(), {
  image: '',
})
const color = ref('#000000')
const options = {
  width: 256,
  height: 256,
  data: props.data,
  type: 'svg' as const,
  margin: 10,
  qrOptions: { typeNumber: 0 as const, mode: 'Byte' as const, errorCorrectionLevel: 'Q' as const },
  imageOptions: { hideBackgroundDots: true, imageSize: 0.4, margin: 2 },
  dotsOptions: { type: 'dots' as const, color: '#000000' },
  backgroundOptions: { color: '#ffffff' },
  image: '',
  cornersSquareOptions: { type: 'extra-rounded' as const, color: '#000000' },
  cornersDotOptions: { type: 'dot' as const, color: '#000000' },
}

const qrCode = new QRCodeStyling(options)
const qrCodeEl = useTemplateRef<HTMLElement>('qrCodeEl')

function updateColor(newColor: string) {
  qrCode.update({
    dotsOptions: { type: 'dots' as const, color: newColor },
    cornersSquareOptions: { type: 'extra-rounded' as const, color: newColor },
    cornersDotOptions: { type: 'dot' as const, color: newColor },
  })
}

watch(color, (newColor) => {
  updateColor(newColor)
})

function downloadQRCode() {
  const slug = props.data.split('/').pop()
  // qr-code-styling 1.9.2 reuses the PNG canvas from the first export, and update() redraws only the SVG.
  // Download from a fresh instance until kozakdenys/qr-code-styling#325 is released.
  new QRCodeStyling(qrCode._options).download({
    extension: 'png',
    name: `qr_${slug}`,
  })
}

onMounted(async () => {
  if (!qrCodeEl.value)
    return
  qrCode.append(qrCodeEl.value)
  if (!props.image)
    return

  const signal = AbortSignal.timeout(3000)
  try {
    const response = await fetch(props.image, { mode: 'cors', credentials: 'omit', signal })
    if (!response.ok)
      return
    const iconUrl = URL.createObjectURL(await response.blob())
    try {
      const icon = new Image()
      icon.src = iconUrl
      await icon.decode()
      if (signal.aborted || !qrCodeEl.value)
        return
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 128
      const context = canvas.getContext('2d')
      if (!context)
        return
      const scale = Math.min(128 / icon.naturalWidth, 128 / icon.naturalHeight)
      const width = icon.naturalWidth * scale
      const height = icon.naturalHeight * scale
      context.drawImage(icon, (128 - width) / 2, (128 - height) / 2, width, height)
      qrCode.update({ image: canvas.toDataURL() })
    }
    finally {
      URL.revokeObjectURL(iconUrl)
    }
  }
  catch {
    // The plain QR is already available for display and download.
  }
})
</script>

<template>
  <div class="flex flex-col items-center gap-4">
    <div
      ref="qrCodeEl"
      :data-text="data"
      role="img"
      :aria-label="$t('links.qr.text_alternative', { url: data })"
      class="rounded-lg border border-border bg-white p-1 shadow-sm"
    />
    <div class="flex items-center gap-4">
      <div class="relative flex items-center">
        <label
          class="
            relative size-11 cursor-pointer overflow-hidden rounded-full border
            border-input ring-offset-background
            focus-within:ring-3 focus-within:ring-ring/50
            lg:size-9
          "
          :style="{ backgroundColor: color }"
          :title="$t('links.change_qr_color')"
        >
          <input
            v-model="color"
            type="color"
            class="absolute inset-0 size-full cursor-pointer opacity-0"
            :aria-label="$t('links.change_qr_color')"
            :title="$t('links.change_qr_color')"
          >
        </label>
      </div>
      <Button
        variant="outline"
        size="sm"
        class="
          min-h-11
          lg:min-h-8
        "
        @click="downloadQRCode"
      >
        <Download aria-hidden="true" class="mr-2 size-4" />
        {{ $t('links.download_qr_code') }}
      </Button>
    </div>
  </div>
</template>

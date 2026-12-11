export function useLocaleDirection() {
  const localeHead = useLocaleHead()
  const isRtl = computed(() => localeHead.value.htmlAttrs?.dir === 'rtl')

  return { isRtl }
}

import { RESERVED_SLUGS } from '../config/link-defaults'

export function parseReservedSlugs(value: string) {
  const words = value
    .split(',')
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean)
  return [...new Set([...RESERVED_SLUGS, ...words])]
}

export function chooseSlug(generate: () => string, reserved: readonly string[] = RESERVED_SLUGS) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const slug = generate()
    if (!reserved.includes(slug.toLowerCase())) return slug
  }
  return ''
}

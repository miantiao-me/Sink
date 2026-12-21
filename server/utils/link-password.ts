import { Buffer } from 'node:buffer'
import { timingSafeEqual as cryptoTimingSafeEqual } from 'node:crypto'

import type { Link } from '#shared/schemas/link'
import {
  isHashedLinkPassword,
  isMaskedLinkPassword,
  LINK_PASSWORD_HASH_PREFIX,
  LINK_PASSWORD_MIN_TAIL_LENGTH,
  LINK_PASSWORD_NO_TAIL_MARKER,
  maskLinkPassword,
} from '#shared/utils/link-password'

const LINK_PASSWORD_ITERATIONS = 10_000
const LINK_PASSWORD_SALT_BYTES = 16
const LINK_PASSWORD_HASH_BITS = 256
const textEncoder = new TextEncoder()

interface StoredLinkPassword {
  iterations: number
  salt: Uint8Array<ArrayBuffer>
  hash: Uint8Array<ArrayBuffer>
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64url')
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const decoded = Buffer.from(value, 'base64url')
  const bytes = new Uint8Array(decoded.byteLength)
  bytes.set(decoded)
  return bytes
}

export async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(a)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(b)),
  ])
  return cryptoTimingSafeEqual(new Uint8Array(hashA), new Uint8Array(hashB))
}

async function deriveLinkPasswordHash(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations,
    },
    key,
    LINK_PASSWORD_HASH_BITS,
  )

  return new Uint8Array(bits)
}

function parseStoredLinkPassword(password: string): StoredLinkPassword | undefined {
  if (!isHashedLinkPassword(password)) return undefined

  const [iterationsValue, saltValue, hashValue] = password
    .slice(LINK_PASSWORD_HASH_PREFIX.length)
    .split(':')
  const iterations = Number(iterationsValue)

  if (!Number.isSafeInteger(iterations) || iterations < 1 || !saltValue || !hashValue)
    return undefined

  try {
    return {
      iterations,
      salt: base64UrlToBytes(saltValue),
      hash: base64UrlToBytes(hashValue),
    }
  } catch {
    return undefined
  }
}

export async function hashLinkPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(LINK_PASSWORD_SALT_BYTES))
  const hash = await deriveLinkPasswordHash(password, salt, LINK_PASSWORD_ITERATIONS)
  const chars = Array.from(password)
  const tail =
    chars.length >= LINK_PASSWORD_MIN_TAIL_LENGTH
      ? bytesToBase64Url(textEncoder.encode(chars.slice(-3).join('')))
      : LINK_PASSWORD_NO_TAIL_MARKER

  return `${LINK_PASSWORD_HASH_PREFIX}${LINK_PASSWORD_ITERATIONS}:${bytesToBase64Url(salt)}:${bytesToBase64Url(hash)}:${tail}`
}

export async function normalizeLinkPasswordForStorage(password: string): Promise<string> {
  if (isMaskedLinkPassword(password)) throw new Error('Masked password cannot be stored')

  if (parseStoredLinkPassword(password)) return password

  return hashLinkPassword(password)
}

export async function verifyLinkPassword(input: string, stored: string): Promise<boolean> {
  const parsed = parseStoredLinkPassword(stored)
  if (!parsed) return timingSafeStringEqual(input, stored)

  const inputHash = await deriveLinkPasswordHash(input, parsed.salt, parsed.iterations)
  return (
    inputHash.byteLength === parsed.hash.byteLength && cryptoTimingSafeEqual(inputHash, parsed.hash)
  )
}

export function sanitizeLinkPassword<T extends { password?: string } | null>(link: T): T {
  if (!link?.password) return link

  return {
    ...link,
    password: maskLinkPassword(link.password),
  }
}

export function sanitizeLinksPassword<T extends { password?: string } | null>(links: T[]): T[] {
  return links.map((link) => sanitizeLinkPassword(link))
}

export async function protectLinkPasswordForExport(link: Link): Promise<Link> {
  if (!link.password) return link

  return {
    ...link,
    password: await normalizeLinkPasswordForStorage(link.password),
  }
}

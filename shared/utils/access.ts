// Accept the two headers copied from Cloudflare, including quoted curl arguments.
export function parseAccessHeaders(text: string) {
  const id = /\bCF-Access-Client-Id["']?[ \t]*:[ \t]*["']?([^\s"',}]+)/i.exec(text)?.[1]
  const secret = /\bCF-Access-Client-Secret["']?[ \t]*:[ \t]*["']?([^\s"',}]+)/i.exec(text)?.[1]
  return id || secret ? { id, secret } : undefined
}

function escapeCsvCell(value: unknown): string {
  let text: string
  if (value === null || value === undefined) {
    text = ''
  } else if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    text = String(value)
  } else {
    text = JSON.stringify(value) ?? ''
  }

  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`

  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`

  return text
}

export function generateCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]

  return `\uFEFF${lines.join('\n')}\n`
}

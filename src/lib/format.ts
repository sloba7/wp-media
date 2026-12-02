import { i18n } from '@/i18n'

const locale = () => i18n.global.locale.value

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  return new Intl.NumberFormat(locale()).format(n)
}

export function formatBytes(bytes: number | null | undefined, digits = 0): string {
  if (bytes === null || bytes === undefined) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = bytes
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(i === 0 ? 0 : v < 10 && digits === 0 ? 1 : digits)} ${units[i]}`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(locale(), { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(locale(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return i18n.global.t('common.never')
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [3600, 'minute'],
    [86400, 'hour'],
    [604800, 'day'],
    [2629800, 'week'],
    [31557600, 'month'],
  ]
  if (diff < 45) return rtf.format(0, 'second')
  let prev = 1
  for (const [limit, unit] of steps) {
    if (diff < limit) return rtf.format(-Math.round(diff / prev), unit)
    prev = limit
  }
  return rtf.format(-Math.round(diff / 31557600), 'year')
}

/** "/wp-content/uploads/2025/02/file.jpg" from a full URL. */
export function shortUrl(url: string | null | undefined): string {
  if (!url) return '—'
  try {
    const u = new URL(url)
    const i = u.pathname.indexOf('/wp-content/')
    return i >= 0 ? u.pathname.slice(i) : u.pathname
  } catch {
    return url
  }
}

export function hostOf(url: string | null | undefined): string {
  if (!url) return ''
  try {
    const u = new URL(url)
    return u.host + (u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '')
  } catch {
    return url
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

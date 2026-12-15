/* Utilitas format & helper UI (locale Indonesia). */

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const duaDesimal = { minimumFractionDigits: 2, maximumFractionDigits: 2 }
const uang = new Intl.NumberFormat('id-ID', duaDesimal)

/** Nominal tanpa "Rp", untuk kolom tabel yang judulnya sudah menyebut rupiah. */
export const formatNominal = (value: number | null | undefined): string => uang.format(Number(value ?? 0))

/** Nominal disimpan sampai sen. */
export const bulatSen = (value: number): number => Math.round(value * 100) / 100

const num = new Intl.NumberFormat('id-ID')

export const formatRupiah = (value: number | null | undefined): string =>
  idr.format(Number(value ?? 0)).replace(/\s/g, ' ')

/** Ringkas: Rp 1,2 T / Rp 345,6 M / Rp 12,4 jt / Rp 950 rb */
export const formatRupiahCompact = (value: number | null | undefined): string => {
  const n = Number(value ?? 0)
  const abs = Math.abs(n)
  if (abs >= 1e12) return `Rp ${uang.format(n / 1e12)} T`
  if (abs >= 1e9) return `Rp ${uang.format(n / 1e9)} M`
  if (abs >= 1e6) return `Rp ${uang.format(n / 1e6)} jt`
  if (abs >= 1e3) return `Rp ${uang.format(n / 1e3)} rb`
  return `Rp ${uang.format(n)}`
}

export const formatNumber = (value: number | null | undefined): string =>
  num.format(Number(value ?? 0))

export const formatPercent = (value: number | null | undefined, digits = 0): string =>
  `${Number(value ?? 0).toLocaleString('id-ID', { maximumFractionDigits: digits })}%`

/** Konversi nominal angka ke kalimat terbilang bahasa Indonesia. */
export const terbilang = (value: number | null | undefined): string => {
  const totalSen = Math.round(Math.abs(Number(value ?? 0)) * 100)
  const n = Math.floor(totalSen / 100)
  const sen = totalSen % 100
  if (totalSen === 0) return 'Nol rupiah'

  const satuan = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']

  const kata = (x: number): string => {
    if (x < 12) return satuan[x]
    if (x < 20) return `${kata(x - 10)} belas`
    if (x < 100) return `${kata(Math.floor(x / 10))} puluh ${kata(x % 10)}`.trim()
    if (x < 200) return `seratus ${kata(x - 100)}`.trim()
    if (x < 1000) return `${kata(Math.floor(x / 100))} ratus ${kata(x % 100)}`.trim()
    if (x < 2000) return `seribu ${kata(x - 1000)}`.trim()
    if (x < 1000000) return `${kata(Math.floor(x / 1000))} ribu ${kata(x % 1000)}`.trim()
    if (x < 1000000000) return `${kata(Math.floor(x / 1000000))} juta ${kata(x % 1000000)}`.trim()
    if (x < 1000000000000) return `${kata(Math.floor(x / 1000000000))} milyar ${kata(x % 1000000000)}`.trim()
    return `${kata(Math.floor(x / 1000000000000))} triliun ${kata(x % 1000000000000)}`.trim()
  }

  const rupiah = `${n ? kata(n) : 'nol'} rupiah`
  const hasil = (sen ? `${rupiah} ${kata(sen)} sen` : rupiah).replace(/\s+/g, ' ').trim()
  return hasil.charAt(0).toUpperCase() + hasil.slice(1)
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const toDate = (value: string | Date | null | undefined): Date | null => {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

export const formatDate = (
  value: string | Date | null | undefined,
  style: 'short' | 'medium' | 'long' = 'medium',
): string => {
  const d = toDate(value)
  if (!d) return '-'
  if (style === 'short') return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  if (style === 'long') return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`
}

export const formatDateTime = (value: string | Date | null | undefined): string => {
  const d = toDate(value)
  if (!d) return '-'
  return `${formatDate(d)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const formatRelative = (value: string | Date | null | undefined): string => {
  const d = toDate(value)
  if (!d) return '-'
  const diff = Date.now() - d.getTime()
  const mins = Math.round(diff / 60_000)
  if (mins < 1) return 'baru saja'
  if (mins < 60) return `${mins} menit lalu`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} hari lalu`
  const months = Math.round(days / 30)
  if (months < 12) return `${months} bulan lalu`
  return `${Math.round(months / 12)} tahun lalu`
}

export const formatBytes = (bytes: number | null | undefined): string => {
  const b = Number(bytes ?? 0)
  if (b <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), units.length - 1)
  return `${(b / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export const initials = (name: string | null | undefined): string =>
  (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?'

export const titleCase = (value: string): string =>
  value
    .toLowerCase()
    .split(/[\s_]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

export const truncate = (value: string, max = 60): string =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value

export const debounce = <A extends unknown[]>(fn: (...args: A) => void, wait = 300) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const wrapped = (...args: A) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn(...args), wait)
  }
  wrapped.cancel = () => timer && clearTimeout(timer)
  return wrapped
}

/** Ekspor data ke CSV (delimiter ; agar aman dibuka di Excel Indonesia). */
export const downloadCsv = (
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): void => {
  const escape = (v: string | number | null | undefined) => {
    // Excel berlokal Indonesia membaca koma sebagai pemisah desimal.
    const s = typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2).replace('.', ',') : String(v ?? '')
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [headers, ...rows].map((row) => row.map(escape).join(';')).join('\r\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

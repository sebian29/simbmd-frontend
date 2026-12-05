export interface Column {
  key: string
  label: string
  align?: 'left' | 'right' | 'center'
  width?: string
  sortable?: boolean
  /** Sembunyikan kolom pada layar kecil (<= 640px). */
  hideSm?: boolean
}

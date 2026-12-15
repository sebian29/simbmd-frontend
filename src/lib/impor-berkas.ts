/** Membaca berkas impor di peramban dengan laporan kemajuan. CSV dan Excel (.xlsx) menghasilkan baris yang sama. */
import { barisDariTabel, dekodeTeks, tabelCsv, tabelTemplat, templatCsv, type BarisImpor, type JenisImpor } from './impor.ts'
import { bacaXlsx, buatXlsx } from './xlsx.ts'

export const MAKS_BYTE_BERKAS = 25 * 1024 * 1024

export interface KemajuanBaca {
  tahap: 'membaca' | 'mengurai'
  /** 0..1 pada tahap ini. */
  bagian: number
  byteDibaca: number
  byteTotal: number
}

const bacaByte = (file: File, onProgres: (dibaca: number, total: number) => void): Promise<ArrayBuffer> =>
  new Promise((selesai, gagal) => {
    const pembaca = new FileReader()
    pembaca.onprogress = (e) => e.lengthComputable && onProgres(e.loaded, e.total)
    pembaca.onerror = () => gagal(new Error('Berkas tidak dapat dibaca.'))
    pembaca.onload = () => {
      onProgres(file.size, file.size)
      selesai(pembaca.result as ArrayBuffer)
    }
    pembaca.readAsArrayBuffer(file)
  })

const adalahXlsx = (nama: string, awal: Uint8Array): boolean =>
  /\.xlsx$/i.test(nama) || (awal[0] === 0x50 && awal[1] === 0x4b && !/\.csv$/i.test(nama))

export async function bacaBerkasImpor(file: File, onProgres: (k: KemajuanBaca) => void): Promise<BarisImpor[]> {
  if (/\.xls$/i.test(file.name)) throw new Error('Format .xls lama tidak didukung. Simpan ulang sebagai .xlsx atau CSV.')
  if (file.size > MAKS_BYTE_BERKAS) throw new Error(`Berkas terlalu besar (maksimal ${MAKS_BYTE_BERKAS / 1024 / 1024} MB).`)
  if (file.size === 0) throw new Error('Berkas kosong.')

  const buf = await bacaByte(file, (dibaca, total) => onProgres({ tahap: 'membaca', bagian: total ? dibaca / total : 1, byteDibaca: dibaca, byteTotal: total }))
  onProgres({ tahap: 'mengurai', bagian: 0, byteDibaca: file.size, byteTotal: file.size })
  const tabel = adalahXlsx(file.name, new Uint8Array(buf, 0, Math.min(4, buf.byteLength)))
    ? await bacaXlsx(buf, { onProgres: (bagian) => onProgres({ tahap: 'mengurai', bagian, byteDibaca: file.size, byteTotal: file.size }) })
    : tabelCsv(dekodeTeks(buf))
  onProgres({ tahap: 'mengurai', bagian: 1, byteDibaca: file.size, byteTotal: file.size })
  return barisDariTabel(tabel)
}

const unduh = (isi: BlobPart, nama: string, tipe: string) => {
  const url = URL.createObjectURL(new Blob([isi], { type: tipe }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nama })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const unduhTemplatExcel = (jenis: JenisImpor): void =>
  unduh(
    buatXlsx([{ nama: 'Data', baris: tabelTemplat(jenis), lebar: tabelTemplat(jenis)[0].map((k) => Math.max(14, k.length + 6)) }]),
    `templat-${jenis}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )

export const unduhTemplatCsv = (jenis: JenisImpor): void => unduh(`﻿${templatCsv(jenis)}`, `templat-${jenis}.csv`, 'text/csv;charset=utf-8')

/** Daftar galat sebagai CSV, untuk diperbaiki di Excel lalu diimpor ulang. */
export const unduhGalat = (galat: string[], nama: string): void =>
  unduh(`﻿no;pesan\r\n${galat.map((g, i) => `${i + 1};"${g.replace(/"/g, '""')}"`).join('\r\n')}\r\n`, nama, 'text/csv;charset=utf-8')

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tabelRkbmd } from '../src/lib/rkbmd-cetak.ts'

const dasar = { kodeBarang: '1.3.2.01', namaBarang: 'Meja', jumlah: 4, satuan: 'Unit', skpdNama: 'Dinas A', tahunAnggaran: 2026, status: 'DIAJUKAN' }
const pilih = (jenis, cakupan = 'DIAJUKAN') => ({ jenis, skpd: 'Dinas A', tahun: 2026, cakupan })

// Jumlah kolom sel kepala harus sama dengan jumlah kolom isi, mengikuti rowspan dan colspan.
const lebarKepala = (kepala) => {
  const terisi = kepala.map(() => [])
  kepala.forEach((baris, r) => {
    let k = 0
    for (const sel of baris) {
      while (terisi[r][k]) k++
      for (let dr = 0; dr < (sel.rowspan ?? 1) && r + dr < kepala.length; dr++) {
        for (let dk = 0; dk < (sel.colspan ?? 1); dk++) terisi[r + dr][k + dk] = true
      }
      k += sel.colspan ?? 1
    }
  })
  return terisi.map((baris) => baris.filter(Boolean).length)
}

test('kepala dan isi kelima format sama lebar', () => {
  const kolom = { PENGADAAN: 15, PEMELIHARAAN: 14, PEMANFAATAN: 11, PEMINDAHTANGANAN: 11, PENGHAPUSAN: 9 }
  for (const [jenis, n] of Object.entries(kolom)) {
    const t = tabelRkbmd([{ ...dasar, jenis }], pilih(jenis))
    assert.equal(t.jumlahKolom, n)
    assert.deepEqual(lebarKepala(t.kepala), t.kepala.map(() => n), jenis)
    for (const baris of t.baris) assert.equal(baris.sel.length, n, jenis)
  }
})

test('draft, ditolak, SKPD lain, dan status belum disetujui tersaring', () => {
  const usulan = [
    { ...dasar, jenis: 'PENGHAPUSAN' },
    { ...dasar, jenis: 'PENGHAPUSAN', status: 'DRAFT' },
    { ...dasar, jenis: 'PENGHAPUSAN', status: 'DITOLAK' },
    { ...dasar, jenis: 'PENGHAPUSAN', skpdNama: 'Dinas B' },
    { ...dasar, jenis: 'PENGHAPUSAN', status: 'DISETUJUI' },
  ]
  assert.equal(tabelRkbmd(usulan, pilih('PENGHAPUSAN')).baris.length, 2)
  assert.equal(tabelRkbmd(usulan, pilih('PENGHAPUSAN', 'DISETUJUI')).baris.length, 1)
})

test('pengadaan dikelompokkan per program dan kondisi pemeliharaan masuk kolomnya', () => {
  const pengadaan = tabelRkbmd(
    [{ ...dasar, jenis: 'PENGADAAN', program: 'Program X' }, { ...dasar, jenis: 'PENGADAAN', program: 'Program X' }],
    pilih('PENGADAAN'),
  )
  assert.deepEqual(pengadaan.baris.map((b) => b.grup ?? b.sel[0]), ['A. Program X', '1', '2'])

  const [, baris] = tabelRkbmd([{ ...dasar, jenis: 'PEMELIHARAAN', kondisi: 'RUSAK_RINGAN' }], pilih('PEMELIHARAAN')).baris
  assert.deepEqual(baris.sel.slice(7, 10), ['', '4', ''])
})

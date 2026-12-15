import { test } from 'node:test'
import assert from 'node:assert/strict'
import { halamanTerurut, bandingTeks } from '../src/lib/pilih.ts'
import { bebanSetahun, jadwalPenyusutan, posisiPenyusutan, rincianKapitalisasi, ringkasTahun } from '../src/lib/penyusutan.ts'

test('halamanTerurut sama dengan mengurutkan seluruh daftar', () => {
  const daftar = Array.from({ length: 5000 }, (_, i) => ({ id: i, k: String((i * 7919) % 97) }))
  const banding = (a, b) => bandingTeks(a.k, b.k) || a.id - b.id
  const penuh = [...daftar].sort(banding)
  for (const [awal, akhir] of [[0, 10], [200, 225], [4990, 5000], [4995, 5005]]) {
    assert.deepEqual(halamanTerurut(daftar, banding, awal, akhir), penuh.slice(awal, akhir))
  }
  assert.equal(daftar[0].id, 0, 'daftar asli tidak diubah')
})

const contoh = []
for (const tanggal of ['2015-01-15', '2019-07-31', '2022-12-01', '2025-05-20', '2026-03-02']) {
  for (const nilaiPerolehan of [999, 1_000_000, 17_345_000, 480_000_001]) {
    for (const umurEkonomis of [0, 4, 5, 40]) contoh.push({ tanggalPerolehan: tanggal, nilaiPerolehan, umurEkonomis })
  }
}

test('jalur cepat tanpa penyesuaian sama dengan jadwal bulanan', () => {
  for (const aset of contoh) {
    const jadwal = jadwalPenyusutan(aset)
    for (const tahun of [2020, 2024, 2026]) {
      const r = ringkasTahun(aset, tahun)
      const rincian = rincianKapitalisasi(aset, tahun)
      if (!rincian.length) continue
      // Selisih paling besar 1 rupiah: jadwal bulanan membawa sisa pecahan pada pembulatan tepat setengah.
      assert.ok(Math.abs(r.nilaiBuku - rincian.at(-1).nilaiBuku) <= 1, JSON.stringify([aset, tahun]))
      assert.ok(Math.abs(r.akumulasi - rincian.at(-1).akumulasi) <= 1)
      assert.ok(Math.abs(r.beban - bebanSetahun(aset, tahun)) <= 1)
      const posisi = posisiPenyusutan(aset, `${tahun + 1}-01-10`)
      assert.ok(Math.abs(posisi.nilaiBuku - r.nilaiBuku) <= 1)
    }
    if (jadwal.length) assert.equal(posisiPenyusutan(aset, '2080-01-01').nilaiBuku, 0)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { barisDariTabel, bacaCsv, dekodeTeks, galatImpor, kolomAsing, kolomKurang, templatCsv } from '../src/lib/impor.ts'
import { hitungPerLevel, indukDariKode, levelDariKode, levelDariTeks, siapkanKodefikasi } from '../src/lib/kodefikasi-impor.ts'
import { bagiBatch, kirimBertahap, persen, sisaMs, teksSisa } from '../src/lib/impor-batch.ts'

const b = (kode, nama, lain = {}) => ({ kode, nama, ...lain })

test('level is read from names, labels, numbers, or the number of code segments', () => {
  assert.equal(levelDariTeks('Sub Rincian Objek'), 'SUB_RINCIAN_OBJEK')
  assert.equal(levelDariTeks('sub-sub rincian objek'), 'SUB_SUB_RINCIAN_OBJEK')
  assert.equal(levelDariTeks('JENIS'), 'JENIS')
  assert.equal(levelDariTeks('4'), 'OBJEK')
  assert.equal(levelDariTeks('Bidang'), null)
  assert.equal(levelDariKode('1.3'), 'AKUN')
  assert.equal(levelDariKode('1.3.2.02'), 'JENIS')
  assert.equal(levelDariKode('1'), null)
  assert.equal(indukDariKode('1.3.2.02'), '1.3.2')
  assert.equal(indukDariKode('1'), null)
})

test('parents are inferred from the code and sorted before their children', () => {
  const { baris, galat } = siapkanKodefikasi([
    b('1.3.2.02', 'Peralatan Komputer'),
    b('1.3', 'Aset Tetap'),
    b('1.3.2', 'Peralatan dan Mesin', { satuan: 'Unit', status: 'Nonaktif' }),
  ])
  assert.deepEqual(galat, [])
  assert.deepEqual(baris.map((x) => [x.kode, x.level, x.kodeInduk, x.nomorBaris]), [
    ['1.3', 'AKUN', null, 3],
    ['1.3.2', 'KELOMPOK', '1.3', 4],
    ['1.3.2.02', 'JENIS', '1.3.2', 2],
  ])
  assert.equal(baris[1].aktif, false)
  assert.equal(baris[1].satuan, 'Unit')
  assert.deepEqual(hitungPerLevel(baris).map((l) => l.jumlah), [1, 1, 1])
})

test('explicit level and parent columns win over the code shape', () => {
  const { baris, galat } = siapkanKodefikasi([
    b('9', 'Akar', { level: 'Akun' }),
    b('9.1.1', 'Anak', { level: 'Kelompok', kode_induk: '9' }),
  ])
  assert.deepEqual(galat, [])
  assert.equal(baris[1].kodeInduk, '9')
})

test('each problem is reported with the row number as seen in the sheet', () => {
  const { galat } = siapkanKodefikasi([
    b('1.3', 'A'),
    b('1.3', 'Ganda'),
    b('abc', 'Bukan kode'),
    b('1.3.1', ''),
    b('1.3.2', 'Level salah', { level: 'Bidang' }),
    b('1', 'Satu ruas'),
    b('1.3.3', 'Status aneh', { status: 'mungkin' }),
    b('1.3.4.01', 'Induk salah level', { kode_induk: '1.3' }),
    b('1.4', 'Akun berinduk', { kode_induk: '1.3' }),
    b('1.5', 'Nama terlalu panjang'.padEnd(200, 'x')),
  ])
  const teks = galat.join('\n')
  assert.match(teks, /Baris 3: kode 1\.3 sudah ada di baris 2/)
  assert.match(teks, /Baris 4: kode "abc"/)
  assert.match(teks, /Baris 5: nama wajib/)
  assert.match(teks, /Baris 6: level "Bidang"/)
  assert.match(teks, /Baris 7: level tidak bisa dibaca/)
  assert.match(teks, /Baris 8: status/)
  assert.match(teks, /Baris 9: induk 1\.3 berlevel Akun, seharusnya Kelompok/)
  assert.match(teks, /Baris 10: level Akun tidak punya induk/)
  assert.match(teks, /Baris 11: nama maksimal/)
})

test('a missing required column is one clear message, not one per row', () => {
  assert.equal(galatImpor('kodefikasi', [{ nama: 'A' }]).length, 1)
  assert.deepEqual(kolomKurang('kodefikasi', [{ nama: 'A' }]), ['kode'])
  assert.deepEqual(kolomKurang('skpd', [{ kode: '1', nama: 'A', singkatan: 'A' }]), [])
  assert.deepEqual(galatImpor('kodefikasi', []), ['Tidak ada baris data.'])
})

test('header aliases and foreign columns', () => {
  const baris = barisDariTabel([['Kode Rekening', 'Nama Rekening', 'Tingkatan', 'Induk', 'Catatan'], ['1.3', 'Aset Tetap', 'Akun', '', 'x']])
  assert.deepEqual(Object.keys(baris[0]), ['kode', 'nama', 'level', 'kode_induk', 'catatan'])
  assert.deepEqual(kolomAsing('kodefikasi', baris), ['catatan'])
})

test('all four templates pass their own validation and survive CSV quoting', () => {
  for (const jenis of ['skpd', 'lokasi', 'dana', 'kodefikasi']) {
    assert.deepEqual(galatImpor(jenis, bacaCsv(templatCsv(jenis)), ['Dinas Contoh']), [], jenis)
  }
  assert.equal(bacaCsv(templatCsv('kodefikasi')).length, 4)
})

test('CSV that is not UTF-8 is read as Windows-1252', () => {
  assert.equal(dekodeTeks(new TextEncoder().encode('Dinas Kesehatan — é').buffer), 'Dinas Kesehatan — é')
  const latin = Uint8Array.from([0x4b, 0x6f, 0x74, 0x61, 0x20, 0xe9]).buffer
  assert.equal(dekodeTeks(latin), 'Kota é')
})

test('batches keep order, report progress, and stop between batches when aborted', async () => {
  assert.deepEqual(bagiBatch([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  const awal = []
  const laporan = []
  const hasil = await kirimBertahap([1, 2, 3, 4, 5], 2, async (batch, a) => (awal.push(a), batch.length), {
    onBatch: (k) => laporan.push([k.batch, k.jumlahBatch, k.baris, k.totalBaris]),
  })
  assert.deepEqual(awal, [0, 2, 4])
  assert.deepEqual(laporan, [[1, 3, 2, 5], [2, 3, 4, 5], [3, 3, 5, 5]])
  assert.equal(hasil.dihentikan, false)

  const kontrol = new AbortController()
  const terputus = await kirimBertahap([1, 2, 3, 4, 5], 2, async () => kontrol.abort(), { sinyal: kontrol.signal })
  assert.equal(terputus.dihentikan, true)
  assert.equal(terputus.terkirim, 2)

  await assert.rejects(kirimBertahap([1, 2, 3], 1, async (x) => { if (x[0] === 2) throw new Error('gagal') }), /gagal/)
})

test('time left follows the pace so far and says nothing before the first batch', () => {
  assert.equal(sisaMs(0, 0, 100, 5000), null)
  assert.equal(sisaMs(0, 25, 100, 5000), 15000)
  assert.equal(sisaMs(0, 100, 100, 5000), 0)
  assert.equal(teksSisa(2000), 'beberapa detik lagi')
  assert.equal(teksSisa(30000), 'sekitar 30 detik lagi')
  assert.equal(teksSisa(125000), 'sekitar 2 menit 5 detik lagi')
  assert.equal(persen(1, 3), 33)
  assert.equal(persen(0, 0), 0)
})

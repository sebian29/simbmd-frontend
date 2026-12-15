import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { bacaXlsx, buatXlsx } from '../src/lib/xlsx.ts'

const buf = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)

/** ZIP dengan kompresi deflate seperti yang ditulis Excel. */
function zipDeflate(berkas) {
  const bagian = []
  const pusat = []
  let offset = 0
  for (const [nama, isi] of Object.entries(berkas)) {
    const n = Buffer.from(nama)
    const asli = Buffer.from(isi)
    const mampat = deflateRawSync(asli)
    const lokal = Buffer.alloc(30 + n.length)
    lokal.writeUInt32LE(0x04034b50, 0)
    lokal.writeUInt16LE(8, 8)
    lokal.writeUInt32LE(mampat.length, 18)
    lokal.writeUInt32LE(asli.length, 22)
    lokal.writeUInt16LE(n.length, 26)
    n.copy(lokal, 30)
    const dir = Buffer.alloc(46 + n.length)
    dir.writeUInt32LE(0x02014b50, 0)
    dir.writeUInt16LE(8, 10)
    dir.writeUInt32LE(mampat.length, 20)
    dir.writeUInt32LE(asli.length, 24)
    dir.writeUInt16LE(n.length, 28)
    dir.writeUInt32LE(offset, 42)
    n.copy(dir, 46)
    bagian.push(lokal, mampat)
    pusat.push(dir)
    offset += lokal.length + mampat.length
  }
  const ukuran = pusat.reduce((a, d) => a + d.length, 0)
  const akhir = Buffer.alloc(22)
  akhir.writeUInt32LE(0x06054b50, 0)
  akhir.writeUInt16LE(pusat.length, 8)
  akhir.writeUInt16LE(pusat.length, 10)
  akhir.writeUInt32LE(ukuran, 12)
  akhir.writeUInt32LE(offset, 16)
  return buf(Buffer.concat([...bagian, ...pusat, akhir]))
}

test('xlsx written here reads back, keeping codes as text and escaping XML', async () => {
  const tabel = [
    ['kode', 'nama', 'uraian'],
    ['1.30', 'Aset & "Tetap" <A>', ''],
    ['1.3.2', 'Peralatan', 'Baris\nbaru'],
  ]
  const hasil = await bacaXlsx(buf(buatXlsx([{ nama: 'Data', baris: tabel, lebar: [12, 30, 20] }])))
  // Sel kosong di ujung baris tidak ditulis, jadi tidak ikut terbaca kembali.
  assert.deepEqual(hasil, [tabel[0], ['1.30', 'Aset & "Tetap" <A>'], tabel[2]])
})

test('reads Excel-style files: deflate, shared strings, gaps, numbers, and the first sheet only', async () => {
  const berkas = zipDeflate({
    'xl/workbook.xml': '<workbook xmlns:r="x"><sheets><sheet name="Pertama" sheetId="1" r:id="rId2"/><sheet name="Kedua" sheetId="2" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>kode</t></si><si><r><t>Aset </t></r><r><t>Tetap &amp; Lain</t></r></si><si><t xml:space="preserve"> Spasi </t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>salah</t></is></c></row></sheetData></worksheet>',
    'xl/worksheets/sheet2.xml':
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
      '<row r="3"><c r="A3"><v>2026</v></c><c r="B3" t="str"><v>x</v></c><c r="D3"><v>2.5E+8</v></c><c r="E3" t="b"><v>1</v></c></row>' +
      '<row r="4"><c r="A4" t="s"><v>2</v></c></row>' +
      '<row r="5"><c r="A5"/></row>' +
      '</sheetData></worksheet>',
  })
  assert.deepEqual(await bacaXlsx(berkas), [
    ['kode', '', 'Aset Tetap & Lain'],
    [],
    ['2026', 'x', '', '250000000', 'TRUE'],
    [' Spasi '],
  ])
})

test('progress reaches 1 and a missing sheet or non-zip file is rejected', async () => {
  const nilai = []
  await bacaXlsx(buf(buatXlsx([{ nama: 'A', baris: [['a'], ['b']] }])), { onProgres: (n) => nilai.push(n) })
  assert.equal(nilai.at(-1), 1)
  await assert.rejects(bacaXlsx(buf(Buffer.from('bukan zip sama sekali, hanya teks biasa'))), /Excel/)
  await assert.rejects(bacaXlsx(zipDeflate({ 'readme.txt': 'x' })), /sheet/)
})

test('a decompressed sheet over the limit is refused', async () => {
  const besar = '<worksheet><sheetData>' + '<row r="1"><c r="A1" t="inlineStr"><is><t>x</t></is></c></row>'.repeat(2000) + '</sheetData></worksheet>'
  const berkas = zipDeflate({ 'xl/worksheets/sheet1.xml': besar })
  await assert.rejects(bacaXlsx(berkas, { batasByte: 1000 }), /terlalu besar/)
})

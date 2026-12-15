import test from 'node:test'
import assert from 'node:assert/strict'
import {
  alamatLengkap, barisKontak, galatDaftarAkun, galatPejabat, galatProfil, galatTahunAnggaran,
  namaPemerintah, pejabatKosong, profilKosong,
} from '../src/lib/setup.ts'

const akun = {
  nama: 'Uji', nip: '199001012015011001', email: 'uji@contoh.go.id',
  username: 'uji.admin', password: 'KataSandi12345',
}
const profil = {
  ...profilKosong(), tingkat: 'PROVINSI', namaDaerah: 'Contoh', provinsi: 'Contoh', kodeProvinsi: '35', ibuKota: 'Kota Contoh',
  alamat: 'Jalan Satu', telepon: '021', email: 'a@contoh.go.id',
}

test('government name and kop lines follow the selected level', () => {
  assert.equal(namaPemerintah(profil), 'Pemerintah Provinsi Contoh')
  assert.equal(alamatLengkap({ ...profil, kodePos: '12345' }), 'Jalan Satu, Kota Contoh, Contoh 12345')
  assert.equal(barisKontak({ ...profil, email: '' }), 'Telepon: 021')
})

test('accounts need a strong password and distinct usernames', () => {
  assert.deepEqual(galatDaftarAkun(akun, null), [])
  assert.equal(galatDaftarAkun({ ...akun, password: 'admin123' }, null).length, 1)
  assert.equal(galatDaftarAkun(akun, { ...akun }).length, 1)
})

test('empty identity and officials are rejected, non-image logos too', () => {
  assert.deepEqual(galatProfil(profil), [])
  assert.ok(galatProfil(profilKosong()).length > 0)
  assert.ok(galatPejabat(pejabatKosong()).length > 0)
  assert.equal(galatProfil({ ...profil, logo: 'data:text/html;base64,AA==' }).length, 1)
})

test('fiscal year stays within one year of today', () => {
  assert.deepEqual(galatTahunAnggaran(2027, 2026), [])
  assert.equal(galatTahunAnggaran(2030, 2026).length, 1)
})

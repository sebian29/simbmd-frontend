import test from 'node:test'
import assert from 'node:assert/strict'
import { alasanSesiDitolak, buatToken, cabutSesi, endpointPublik, pemilikSesi } from '../src/lib/mock/sesi.ts'
import { pesanSesi } from '../src/lib/sesi.ts'

const akun = [{ id: 'u1', username: 'budi', aktif: true }]

test('revoking ends earlier sessions but not later logins', () => {
  const lama = buatToken(akun[0], 1000)
  assert.equal(pemilikSesi(lama, akun)?.id, 'u1')
  cabutSesi('u1', 'SESI_PASSWORD_DIRESET', 2000)
  assert.equal(alasanSesiDitolak(lama, akun), 'SESI_PASSWORD_DIRESET')
  assert.equal(pemilikSesi(buatToken(akun[0], 3000), akun)?.id, 'u1')
})

test('deactivated sessions stay dead after the account is reactivated', () => {
  const akunLain = { id: 'u3', username: 'dedi', aktif: true }
  const token = buatToken(akunLain, 1000)
  cabutSesi('u3', 'SESI_AKUN_NONAKTIF', 2000)
  assert.equal(alasanSesiDitolak(token, [{ ...akunLain, aktif: false }]), 'SESI_AKUN_NONAKTIF')
  assert.equal(alasanSesiDitolak(token, [akunLain]), 'SESI_AKUN_NONAKTIF')
})

test('renamed, removed, or malformed tokens are rejected with a reason', () => {
  const token = buatToken({ id: 'u2', username: 'sri' })
  assert.equal(alasanSesiDitolak(token, [{ id: 'u2', username: 'sri.baru' }]), 'SESI_USERNAME_DIUBAH')
  assert.equal(alasanSesiDitolak(token, []), 'SESI_BERAKHIR')
  assert.equal(pemilikSesi('rusak', akun), null)
  assert.equal(pesanSesi('TIDAK_DIKENAL'), pesanSesi('SESI_BERAKHIR'))
})

test('only the listed method and path pairs are public', () => {
  assert.ok(endpointPublik('POST', '/auth/login'))
  assert.ok(endpointPublik('GET', '/setup/status'))
  assert.ok(endpointPublik('POST', '/setup'))
  assert.equal(endpointPublik('GET', '/users'), false)
  assert.equal(endpointPublik('GET', '/auth/me'), false)
  assert.equal(endpointPublik('GET', '/settings/instansi'), false)
  assert.equal(endpointPublik('DELETE', '/setup'), false)
})

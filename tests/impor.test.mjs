import test from 'node:test'
import assert from 'node:assert/strict'
import { angkaRupiah, bacaCsv, galatImpor, templatCsv } from '../src/lib/impor.ts'
import { galatPasswordBaru } from '../src/lib/setup.ts'
import { alasanTolakHapus, alasanTolakKelola, alasanTolakNonaktif, alasanTolakSentuh, canResetPassword } from '../src/lib/user-management-permissions.ts'

test('CSV keeps quoted separators and skips blank lines', () => {
  const baris = bacaCsv('﻿Kode;Nama;Singkatan;Alamat\r\n1;"Dinas A; B";DA;"Jalan ""Satu"", 2"\r\n;;;\r\n')
  assert.deepEqual(baris, [{ kode: '1', nama: 'Dinas A; B', singkatan: 'DA', alamat: 'Jalan "Satu", 2' }])
  assert.equal(bacaCsv('kode,nama\n1,A')[0].nama, 'A')
})

test('each template passes its own validation', () => {
  for (const jenis of ['skpd', 'lokasi', 'dana']) {
    assert.deepEqual(galatImpor(jenis, bacaCsv(templatCsv(jenis)), ['Dinas Contoh']), [], jenis)
  }
})

test('missing, duplicated, and unknown references are rejected', () => {
  const skpd = { kode: '010101', nama: 'A', singkatan: 'A' }
  assert.equal(galatImpor('skpd', [{ kode: '01.01.01.00001', nama: 'U' }], ['01.01']).length, 1)
  assert.deepEqual(galatImpor('skpd', [{ kode: '01.01.01.00001', nama: 'U' }], ['01.01.01']), [])
  assert.equal(galatImpor('skpd', [skpd, skpd]).length, 1)
  assert.equal(galatImpor('skpd', [{ ...skpd, nama: '' }]).length, 1)
  assert.equal(galatImpor('lokasi', [{ nama: 'G', skpd: 'X', jenis: 'GEDUNG' }], ['A']).length, 1)
  assert.ok(Number.isNaN(angkaRupiah('1.5')))
  assert.equal(angkaRupiah('1.000.000'), 1000000)
})

test('new password must be strong, different, and repeated correctly', () => {
  assert.equal(galatPasswordBaru('pengguna123', 'KataSandi12345', 'KataSandi12345'), '')
  assert.ok(galatPasswordBaru('KataSandi12345', 'KataSandi12345', 'KataSandi12345'))
  assert.ok(galatPasswordBaru('x', 'pendek1', 'pendek1'))
  assert.ok(galatPasswordBaru('x', 'KataSandi12345', 'lain'))
})

test('password reset follows role limits and never targets yourself', () => {
  assert.equal(canResetPassword('ADMIN_BMD', 'VIEWER', false), true)
  assert.equal(canResetPassword('ADMIN_BMD', 'SUPER_ADMIN', false), false)
  assert.equal(canResetPassword('SUPER_ADMIN', 'SUPER_ADMIN', false), true)
  assert.equal(canResetPassword('SUPER_ADMIN', 'VIEWER', true), false)
  assert.equal(canResetPassword('AUDITOR', 'VIEWER', false), false)
})

test('deactivation never targets yourself or lets Admin BMD touch Super Admin', () => {
  assert.ok(alasanTolakNonaktif('SUPER_ADMIN', 'SUPER_ADMIN', true))
  assert.ok(alasanTolakNonaktif('ADMIN_BMD', 'SUPER_ADMIN', false))
  assert.ok(alasanTolakNonaktif('AUDITOR', 'VIEWER', false))
  assert.equal(alasanTolakNonaktif('ADMIN_BMD', 'VIEWER', false), '')
  assert.equal(alasanTolakNonaktif('SUPER_ADMIN', 'SUPER_ADMIN', false), '')
})

test('only Super Admin touches Super Admin, and nobody deletes themselves', () => {
  assert.ok(alasanTolakSentuh('ADMIN_BMD', 'SUPER_ADMIN'))
  assert.equal(alasanTolakSentuh('SUPER_ADMIN', 'SUPER_ADMIN'), '')
  assert.equal(alasanTolakSentuh('ADMIN_BMD', 'ADMIN_BMD'), '')
  assert.ok(alasanTolakHapus('SUPER_ADMIN', 'SUPER_ADMIN', true))
  assert.ok(alasanTolakHapus('ADMIN_BMD', 'SUPER_ADMIN', false))
  assert.equal(alasanTolakHapus('ADMIN_BMD', 'VIEWER', false), '')
})

test('only managers write users, and only Super Admin grants Super Admin', () => {
  assert.ok(alasanTolakKelola('PENGURUS_BARANG'))
  assert.ok(alasanTolakKelola(undefined))
  assert.equal(alasanTolakKelola('ADMIN_BMD'), '')
  assert.ok(alasanTolakKelola('ADMIN_BMD', 'SUPER_ADMIN'))
  assert.equal(alasanTolakKelola('ADMIN_BMD', 'ADMIN_BMD'), '')
  assert.equal(alasanTolakKelola('SUPER_ADMIN', 'SUPER_ADMIN'), '')
})

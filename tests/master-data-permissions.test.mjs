import test from 'node:test'
import assert from 'node:assert/strict'
import { canAddMasterData } from '../src/lib/master-data-permissions.ts'

test('Super Admin and Admin BMD can add master data', () => {
  assert.equal(canAddMasterData('SUPER_ADMIN'), true)
  assert.equal(canAddMasterData('ADMIN_BMD'), true)
})

test('other roles and missing roles cannot add master data', () => {
  for (const role of ['PENGURUS_BARANG', 'PENYIMPAN_BARANG', 'KEPALA_SKPD', 'AUDITOR', 'VIEWER', null, undefined]) {
    assert.equal(canAddMasterData(role), false, `role ${role} must be read-only`)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { canAssignUserRole, canDeleteUser, canManageUsers } from '../src/lib/user-management-permissions.ts'

test('only Super Admin and Admin BMD can manage users', () => {
  assert.equal(canManageUsers('SUPER_ADMIN'), true)
  assert.equal(canManageUsers('ADMIN_BMD'), true)

  for (const role of ['PENGURUS_BARANG', 'PENYIMPAN_BARANG', 'KEPALA_SKPD', 'AUDITOR', 'VIEWER', null, undefined]) {
    assert.equal(canManageUsers(role), false, `role ${role} must not access user management`)
  }
})

test('only Super Admin can assign the Super Admin role', () => {
  assert.equal(canAssignUserRole('SUPER_ADMIN', 'SUPER_ADMIN'), true)
  assert.equal(canAssignUserRole('ADMIN_BMD', 'ADMIN_BMD'), true)
  assert.equal(canAssignUserRole('ADMIN_BMD', 'SUPER_ADMIN'), false)
  assert.equal(canAssignUserRole('VIEWER', 'ADMIN_BMD'), false)
})

test('cannot delete yourself or delete Super Admin without Super Admin access', () => {
  assert.equal(canDeleteUser('SUPER_ADMIN', 'SUPER_ADMIN', false), true)
  assert.equal(canDeleteUser('ADMIN_BMD', 'PENGURUS_BARANG', false), true)
  assert.equal(canDeleteUser('ADMIN_BMD', 'SUPER_ADMIN', false), false)
  assert.equal(canDeleteUser('SUPER_ADMIN', 'SUPER_ADMIN', true), false)
})

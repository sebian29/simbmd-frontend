import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLocationCoordinates } from '../src/lib/location-coordinates.ts'

test('location coordinates may be omitted', () => {
  assert.equal(parseLocationCoordinates('', ''), undefined)
})

test('location coordinates accept valid numeric values', () => {
  assert.deepEqual(parseLocationCoordinates('-6.9175', '107.6191'), {
    lat: -6.9175,
    lng: 107.6191,
  })
  assert.deepEqual(parseLocationCoordinates(-90, 180), { lat: -90, lng: 180 })
})

test('location coordinates must be supplied as a pair', () => {
  assert.throws(() => parseLocationCoordinates('-6.9', ''), /latitude dan longitude/i)
})

test('location coordinates enforce geographic bounds and finite numbers', () => {
  assert.throws(() => parseLocationCoordinates('-91', '107'), /latitude/i)
  assert.throws(() => parseLocationCoordinates('-6', '181'), /longitude/i)
  assert.throws(() => parseLocationCoordinates('north', '107'), /latitude/i)
})

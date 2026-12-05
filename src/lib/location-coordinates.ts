export type CoordinateInput = string | number | null | undefined

export interface Coordinates {
  lat: number
  lng: number
}

const hasValue = (value: CoordinateInput): boolean =>
  value !== null && value !== undefined && (typeof value !== 'string' || value.trim() !== '')

export const parseLocationCoordinates = (
  latitude: CoordinateInput,
  longitude: CoordinateInput,
): Coordinates | undefined => {
  const hasLatitude = hasValue(latitude)
  const hasLongitude = hasValue(longitude)

  if (!hasLatitude && !hasLongitude) return undefined
  if (!hasLatitude || !hasLongitude) {
    throw new Error('Isi latitude dan longitude bersama-sama.')
  }

  const lat = Number(latitude)
  const lng = Number(longitude)

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error('Latitude harus berupa angka antara -90 dan 90.')
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Longitude harus berupa angka antara -180 dan 180.')
  }

  return { lat, lng }
}

/**
 * Kode label: penanda pendek dan permanen pada stiker barang, di samping NIBAR dan kode register
 * yang tetap dipakai pada dokumen resmi.
 * Susunan tanpa pemisah: golongan KIB saat dicatat, waktu pencatatan yyMMddHHmmss, nomor urut 6 digit.
 */
import type { KibCode } from './types.ts'

const dua = (n: number): string => String(n).padStart(2, '0')

export const susunKodeLabel = (kib: KibCode, waktu: Date, urut: number): string =>
  [
    kib,
    dua(waktu.getFullYear() % 100),
    dua(waktu.getMonth() + 1),
    dua(waktu.getDate()),
    dua(waktu.getHours()),
    dua(waktu.getMinutes()),
    dua(waktu.getSeconds()),
    String(urut).padStart(6, '0'),
  ].join('')

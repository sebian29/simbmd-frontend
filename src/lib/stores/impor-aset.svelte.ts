/** Pekerjaan impor aset. Hidup di luar halaman, jadi tetap berjalan saat pengguna membuka menu lain. */
import { api } from '$lib/api'
import { BATCH_ASET } from '$lib/impor-aset'
import { kirimBertahap, sisaMs } from '$lib/impor-batch'
import type { BarisImpor } from '$lib/impor'
import { toast } from '$lib/stores/toast.svelte'
import { formatNumber } from '$lib/utils/format'

export interface BarisDitolak {
  /** Nomor baris di berkas; baris judul adalah 1. */
  nomor: number
  pesan: string
  data: BarisImpor
}

type Status = 'kosong' | 'berjalan' | 'selesai' | 'dihentikan' | 'gagal'

const tahanTutup = (event: BeforeUnloadEvent) => event.preventDefault()

class ImporAset {
  status = $state<Status>('kosong')
  berkas = $state('')
  total = $state(0)
  diproses = $state(0)
  ditambahkan = $state(0)
  ditolak = $state.raw<BarisDitolak[]>([])
  pesanGalat = $state('')
  sisa = $state<number | null>(null)
  /** Naik setiap ada aset baru tersimpan, supaya daftar aset tahu kapan memuat ulang. */
  versi = $state(0)
  /** Naik saat pengguna memilih "Lihat data aset", supaya daftar kembali ke urutan terbaru. */
  lihat = $state(0)
  #pembatal: AbortController | null = null

  get berjalan(): boolean {
    return this.status === 'berjalan'
  }

  async mulai(berkas: string, baris: BarisImpor[], izinkanKembar = false): Promise<void> {
    if (this.berjalan) return
    const pembatal = new AbortController()
    this.#pembatal = pembatal
    this.status = 'berjalan'
    this.berkas = berkas
    this.total = baris.length
    this.diproses = 0
    this.ditambahkan = 0
    this.ditolak = []
    this.pesanGalat = ''
    this.sisa = null
    window.addEventListener('beforeunload', tahanTutup)
    const mulaiMs = Date.now()
    const imporId = `imp-${mulaiMs.toString(36)}`
    try {
      const { dihentikan } = await kirimBertahap(
        baris,
        BATCH_ASET,
        async (batch, awal) => {
          const hasil = await api.assets.impor({ baris: batch, imporId, awal, izinkanKembar })
          // Dibuang (keluar akun) saat permintaan berjalan: jangan menulis ke pekerjaan berikutnya.
          if (this.#pembatal !== pembatal) return
          this.ditambahkan += hasil.ditambahkan
          this.ditolak = [...this.ditolak, ...hasil.galat.map((g) => ({ nomor: awal + g.indeks + 2, pesan: g.pesan, data: batch[g.indeks] }))]
          this.diproses = awal + batch.length
          this.sisa = sisaMs(mulaiMs, this.diproses, this.total, Date.now())
          if (hasil.ditambahkan) this.versi++
        },
        { sinyal: pembatal.signal },
      )
      if (this.#pembatal !== pembatal) return
      this.status = dihentikan ? 'dihentikan' : 'selesai'
      if (!dihentikan) toast.success(`Impor selesai: ${formatNumber(this.ditambahkan)} aset ditambahkan.`)
    } catch (err) {
      if (this.#pembatal !== pembatal) return
      this.status = 'gagal'
      this.pesanGalat = (err as { messageForUser?: string }).messageForUser ?? 'Impor terhenti karena server tidak menjawab.'
      toast.error(this.pesanGalat)
    } finally {
      if (this.#pembatal === pembatal) window.removeEventListener('beforeunload', tahanTutup)
    }
  }

  /** Batch yang sedang dikirim tetap dituntaskan. */
  hentikan(): void {
    this.#pembatal?.abort()
  }

  buang(): void {
    this.#pembatal?.abort()
    this.#pembatal = null
    window.removeEventListener('beforeunload', tahanTutup)
    this.status = 'kosong'
    this.ditolak = []
  }
}

export const imporAset = new ImporAset()

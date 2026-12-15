/** Mengurai berkas di luar utas utama supaya layar tetap bisa dipakai. */
import { bacaBerkasImpor } from './impor-berkas'

self.onmessage = async (event: MessageEvent<File>) => {
  try {
    const baris = await bacaBerkasImpor(event.data, (kemajuan) => self.postMessage({ kemajuan }))
    self.postMessage({ baris })
  } catch (err) {
    self.postMessage({ galat: (err as Error).message || 'Berkas tidak dapat dibaca.' })
  }
}

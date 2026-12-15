<script lang="ts">
  import type { BarisImpor } from '$lib/impor'
  import type { SkpdCreate } from '$lib/types'
  import ImporCsv from './ImporCsv.svelte'
  import { levelDariKode, rapikanKodeUnit } from '$lib/organisasi'

  let { daftar = $bindable() }: { daftar: SkpdCreate[] } = $props()

  const kosong = (): SkpdCreate => ({ kode: '', nama: '', singkatan: '', kepala: '', pengurusBarang: '', alamat: '', telepon: '' })
  let draf = $state(kosong())
  let galat = $state('')
  let diimpor = $state(0)
  let dilewati = $state(0)

  const kodeSkpd = (kode: string) => {
    const rapi = rapikanKodeUnit(kode)
    return rapi && levelDariKode(rapi) === 'PENGGUNA' ? rapi : ''
  }

  const KOLOM: { kunci: keyof SkpdCreate; label: string; wajib?: boolean }[] = [
    { kunci: 'kode', label: 'Kode SKPD', wajib: true },
    { kunci: 'singkatan', label: 'Singkatan', wajib: true },
    { kunci: 'nama', label: 'Nama SKPD', wajib: true },
    { kunci: 'kepala', label: 'Kepala' },
    { kunci: 'pengurusBarang', label: 'Pengurus barang' },
    { kunci: 'telepon', label: 'Telepon' },
    { kunci: 'alamat', label: 'Alamat kantor' },
  ]

  const tambah = () => {
    if (!draf.kode.trim() || !draf.nama.trim() || !draf.singkatan.trim()) galat = 'Kode, singkatan, dan nama wajib diisi.'
    else if (!kodeSkpd(draf.kode)) galat = 'Kode SKPD 6 digit, misalnya 01.02.01.'
    else if (daftar.some((s) => s.kode === kodeSkpd(draf.kode))) galat = 'Kode SKPD sudah ada di daftar.'
    else {
      daftar.push({ ...draf, kode: kodeSkpd(draf.kode), nama: draf.nama.trim(), singkatan: draf.singkatan.trim() })
      draf = kosong()
      galat = ''
    }
  }

  const impor = (baris: BarisImpor[]) => {
    // Urusan, bidang, dan unit di bawah SKPD tidak masuk setup awal.
    const skpd = baris.filter((b) => kodeSkpd(b.kode))
    dilewati = baris.length - skpd.length
    const baru = skpd.map((b) => ({
      kode: kodeSkpd(b.kode), nama: b.nama, singkatan: b.singkatan, kepala: b.kepala ?? '',
      pengurusBarang: b.pengurus_barang ?? '', alamat: b.alamat ?? '', telepon: b.telepon ?? '',
    }))
    const kode = new Set(baru.map((s) => s.kode))
    if (!baru.length) return
    daftar = [...daftar.filter((s) => !kode.has(s.kode)), ...baru]
    diimpor = baru.length
  }

  /** Enter pada isian SKPD menambah baris, bukan memajukan langkah wizard. */
  const tekan = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    tambah()
  }
</script>

<p class="mb-16">Minimal satu perangkat daerah. Alamat yang kosong membuat kop SKPD memakai alamat daerah.</p>
<ImporCsv jenis="skpd" onbaca={impor} />
{#if diimpor}<p class="text-sm mt-8" role="status">{diimpor} SKPD dibaca dari berkas.</p>{/if}
{#if dilewati}<p class="text-sm mt-8" role="status">{dilewati} baris urusan, bidang, atau unit di bawah SKPD dilewati. Impor lagi dari Master Data setelah setup.</p>{/if}

<h3 class="section-title mt-24">Tambah satu per satu</h3>
<div class="form-grid">
  {#each KOLOM as k (k.kunci)}
    <div class="field" class:span-2={k.kunci === 'nama' || k.kunci === 'alamat'}>
      <label class="field__label" for="skpd-{k.kunci}">{k.label} {#if k.wajib}<span class="req">*</span>{/if}</label>
      <input id="skpd-{k.kunci}" class="input" bind:value={draf[k.kunci]} onkeydown={tekan} />
    </div>
  {/each}
</div>
{#if galat}<div class="note note--danger mt-8" role="alert">{galat}</div>{/if}
<button type="button" class="btn mt-8 sentuh" onclick={tambah}>Tambahkan SKPD</button>

<h3 class="section-title mt-24">Daftar SKPD ({daftar.length})</h3>
{#if daftar.length}
  <ul class="daftar">
    {#each daftar as s, i (s.kode)}
      <li>
        <div>
          <strong>{s.kode} {s.nama}</strong>
          <div class="text-sm text-muted">{s.alamat || 'Memakai alamat daerah'}</div>
        </div>
        <button type="button" class="btn btn--sm sentuh" onclick={() => daftar.splice(i, 1)} aria-label="Hapus {s.nama}">Hapus</button>
      </li>
    {/each}
  </ul>
{:else}
  <p class="text-muted">Belum ada SKPD.</p>
{/if}

<style>
  .sentuh { min-height: 44px; }
  .daftar { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; }
  .daftar li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
</style>

<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { toast } from '$lib/stores/toast.svelte'
  import type { UnitOrganisasi, UnitOrganisasiInput } from '$lib/types'
  import { LEVEL_UNIT, LEVEL_UNIT_LABEL, lebarSegmen, type LevelUnit } from '$lib/organisasi'
  import { formatNumber } from '$lib/utils/format'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'

  let { bolehUbah, onberubah }: { bolehUbah: boolean; onberubah: () => void } = $props()

  let daftar = $state<UnitOrganisasi[]>([])
  let memuat = $state(true)
  let galatMuat = $state('')
  let q = $state('')
  let saringLevel = $state<LevelUnit | ''>('')

  let terbuka = $state(false)
  let diubah = $state<UnitOrganisasi | null>(null)
  let level = $state<LevelUnit>('PENGGUNA')
  let isi = $state<UnitOrganisasiInput>(kosong())
  let galat = $state('')
  let menyimpan = $state(false)

  function kosong(): UnitOrganisasiInput {
    return { parentId: null, segmen: '', nama: '', singkatan: '', kepala: '', pengurusBarang: '', alamat: '', telepon: '', aktif: true }
  }

  const indeks = (l: LevelUnit) => LEVEL_UNIT.indexOf(l)
  const perId = $derived(new Map(daftar.map((u) => [u.id, u])))
  const levelInduk = $derived(indeks(level) > 0 ? LEVEL_UNIT[indeks(level) - 1] : null)
  const opsiInduk = $derived(daftar.filter((u) => u.level === levelInduk && u.id !== diubah?.id))
  const kodeLengkap = $derived(
    [isi.parentId ? perId.get(isi.parentId)?.kode : '', isi.segmen ? isi.segmen.padStart(lebarSegmen(level), '0') : '…']
      .filter(Boolean)
      .join('.'),
  )
  const kodeBerubah = $derived(Boolean(diubah && isi.segmen && kodeLengkap !== diubah.kode))

  const tampil = $derived.by(() => {
    const kata = q.trim().toLowerCase()
    return daftar.filter(
      (u) =>
        (!saringLevel || u.level === saringLevel) &&
        (!kata || `${u.kode} ${u.nama} ${u.singkatan ?? ''} ${u.kepala ?? ''}`.toLowerCase().includes(kata)),
    )
  })

  const pesan = (err: unknown, cadangan: string) => {
    const e = err as { detail?: string; messageForUser?: string; title?: string }
    return [e.title, e.detail].filter(Boolean).join('. ') || e.messageForUser || cadangan
  }

  export async function muat() {
    memuat = true
    galatMuat = ''
    try {
      daftar = await api.master.organisasi()
    } catch (err) {
      galatMuat = pesan(err, 'Gagal memuat organisasi.')
    } finally {
      memuat = false
    }
  }

  export function tambah(induk?: UnitOrganisasi) {
    diubah = null
    galat = ''
    level = induk ? LEVEL_UNIT[indeks(induk.level) + 1] : 'PENGGUNA'
    isi = { ...kosong(), parentId: induk?.id ?? null }
    terbuka = true
  }

  const ubah = (u: UnitOrganisasi) => {
    diubah = u
    galat = ''
    level = u.level
    isi = {
      parentId: u.parentId, segmen: u.kode.split('.').at(-1)!, nama: u.nama, singkatan: u.singkatan ?? '',
      kepala: u.kepala ?? '', pengurusBarang: u.pengurusBarang ?? '', alamat: u.alamat ?? '', telepon: u.telepon ?? '', aktif: u.aktif,
    }
    terbuka = true
  }

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (menyimpan) return
    menyimpan = true
    galat = ''
    try {
      const body = $state.snapshot(isi)
      if (diubah) await api.master.ubahUnit(diubah.id, body)
      else await api.master.tambahUnit(body)
      toast.success(`${isi.nama.trim()} tersimpan.`)
      terbuka = false
      await muat()
      onberubah()
    } catch (err) {
      galat = pesan(err, 'Gagal menyimpan.')
    } finally {
      menyimpan = false
    }
  }

  const hapus = async (u: UnitOrganisasi) => {
    if (!confirm(`Hapus ${LEVEL_UNIT_LABEL[u.level]} ${u.kode} ${u.nama}?`)) return
    try {
      await api.master.hapusUnit(u.id)
      toast.success(`${u.nama} dihapus.`)
      await muat()
      onberubah()
    } catch (err) {
      toast.error(pesan(err, 'Gagal menghapus.'))
    }
  }

  onMount(() => void muat())
</script>

<div class="card__body">
  <div class="note mb-16">
    <Icon name="database" />
    <span>
      Berjenjang: Urusan, Bidang, SKPD, Kuasa Pengguna, Sub Kuasa Pengguna. Susunan digitnya mengikuti kode lokasi
      Permendagri 108/2016. Lampiran itu tidak memuat daftar nama, jadi isi sesuai ketetapan daerah atau lewat impor.
    </span>
  </div>
  <div class="row gap-8 row--wrap mb-16">
    <div class="input-group cari">
      <Icon name="search" />
      <input class="input" placeholder="Cari kode, nama, atau singkatan…" aria-label="Cari unit organisasi" bind:value={q} />
    </div>
    <select class="select saring" aria-label="Saring menurut tingkatan" bind:value={saringLevel}>
      <option value="">Semua tingkatan</option>
      {#each LEVEL_UNIT as l (l)}<option value={l}>{LEVEL_UNIT_LABEL[l]}</option>{/each}
    </select>
  </div>

  {#if galatMuat}
    <div class="note note--danger mb-16" role="alert">
      <Icon name="alert" /><div class="grow">{galatMuat}</div>
      <button class="btn btn--sm" onclick={muat}>Coba lagi</button>
    </div>
  {/if}

  <div class="table-wrap" aria-busy={memuat}>
    <table class="table">
      <thead>
        <tr>
          <th>Kode</th><th>Nama</th><th>Tingkatan</th><th class="text-right">Aset</th><th>Status</th>
          {#if bolehUbah}<th class="text-right">Aksi</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each tampil as u (u.id)}
          <tr>
            <td class="mono nowrap">{u.kode}</td>
            <td>
              <div class="nama" style="padding-left:{indeks(u.level) * 16}px">
                <div class:primary={u.level === 'PENGGUNA'}>{u.nama}</div>
                {#if u.singkatan || u.kepala}<div class="text-xs text-muted">{[u.singkatan, u.kepala].filter(Boolean).join(' · ')}</div>{/if}
              </div>
            </td>
            <td><span class="badge badge--outline badge--sm">{LEVEL_UNIT_LABEL[u.level]}</span></td>
            <td class="text-right">{u.level === 'PENGGUNA' ? formatNumber(u.jumlahAset ?? 0) : '-'}</td>
            <td><span class="badge badge--{u.aktif ? 'success' : 'neutral'} badge--dot badge--sm">{u.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
            {#if bolehUbah}
              <td class="text-right">
                <div class="cell-actions">
                  {#if u.level !== 'SUB_KUASA'}
                    <button class="btn btn--sm btn--icon" type="button" onclick={() => tambah(u)} aria-label="Tambah bawahan {u.nama}" title="Tambah bawahan"><Icon name="plus" size={14} /></button>
                  {/if}
                  <button class="btn btn--soft btn--icon btn--sm" type="button" onclick={() => ubah(u)} aria-label="Ubah {u.nama}" title="Ubah"><Icon name="edit" size={14} /></button>
                  <button class="btn btn--danger-ghost btn--icon btn--sm" type="button" onclick={() => hapus(u)} aria-label="Hapus {u.nama}" title="Hapus"><Icon name="trash" size={14} /></button>
                </div>
              </td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if !memuat && !tampil.length}
    <div class="empty">
      <div class="empty__title">{daftar.length ? 'Tidak ada unit yang cocok' : 'Belum ada unit organisasi'}</div>
    </div>
  {/if}
</div>

<Modal
  open={terbuka}
  title={diubah ? `Ubah ${LEVEL_UNIT_LABEL[diubah.level]}` : 'Tambah unit organisasi'}
  subtitle={diubah ? diubah.nama : 'Pilih tingkatan, lalu induknya.'}
  onclose={() => !menyimpan && (terbuka = false)}
>
  <form id="unit-form" class="form-grid" onsubmit={simpan}>
    <div class="field">
      <label class="field__label" for="unit-level">Tingkatan</label>
      <select id="unit-level" class="select" value={level} disabled={!!diubah} onchange={(e) => { level = e.currentTarget.value as LevelUnit; isi.parentId = null }}>
        {#each LEVEL_UNIT as l (l)}<option value={l}>{LEVEL_UNIT_LABEL[l]}</option>{/each}
      </select>
    </div>
    <div class="field">
      <label class="field__label" for="unit-induk">Induk {#if levelInduk}<span class="req">*</span>{/if}</label>
      <select id="unit-induk" class="select" required={!!levelInduk} disabled={!levelInduk} value={isi.parentId ?? ''} onchange={(e) => (isi.parentId = e.currentTarget.value || null)}>
        <option value="" disabled>{levelInduk ? `Pilih ${LEVEL_UNIT_LABEL[levelInduk]}` : 'Tidak ada'}</option>
        {#each opsiInduk as u (u.id)}<option value={u.id}>{u.kode} · {u.nama}</option>{/each}
      </select>
    </div>
    <div class="field span-2">
      <label class="field__label" for="unit-kode">Kode <span class="req">*</span></label>
      <input id="unit-kode" class="input mono" inputmode="numeric" maxlength={lebarSegmen(level)} required bind:value={isi.segmen} />
      <span class="field__hint">{lebarSegmen(level)} digit. Kode lengkap: <span class="mono">{kodeLengkap}</span></span>
      {#if kodeBerubah}
        <span class="field__hint peringatan" role="status">
          Kode unit di bawahnya ikut berubah. Kode register dan NIBAR aset terkait disusun ulang, sehingga label yang sudah dicetak perlu dicetak ulang.
        </span>
      {/if}
    </div>
    <div class="field span-2">
      <label class="field__label" for="unit-nama">Nama <span class="req">*</span></label>
      <input id="unit-nama" class="input" maxlength="160" required bind:value={isi.nama} />
    </div>
    {#if level === 'PENGGUNA'}
      <div class="field">
        <label class="field__label" for="unit-singkatan">Singkatan <span class="req">*</span></label>
        <input id="unit-singkatan" class="input" maxlength="30" required bind:value={isi.singkatan} />
      </div>
      <div class="field">
        <label class="field__label" for="unit-pengurus">Pengurus barang</label>
        <input id="unit-pengurus" class="input" bind:value={isi.pengurusBarang} />
      </div>
      <div class="field span-2">
        <label class="field__label" for="unit-alamat">Alamat kantor</label>
        <input id="unit-alamat" class="input" bind:value={isi.alamat} />
        <span class="field__hint">Dipakai pada kop SKPD. Kosongkan untuk memakai alamat daerah.</span>
      </div>
      <div class="field">
        <label class="field__label" for="unit-telepon">Telepon</label>
        <input id="unit-telepon" class="input" type="tel" bind:value={isi.telepon} />
      </div>
    {/if}
    {#if indeks(level) >= indeks('PENGGUNA')}
      <div class="field">
        <label class="field__label" for="unit-kepala">Kepala</label>
        <input id="unit-kepala" class="input" bind:value={isi.kepala} />
      </div>
    {/if}
    <div class="field">
      <label class="field__label" for="unit-aktif">Status</label>
      <select id="unit-aktif" class="select" bind:value={isi.aktif}>
        <option value={true}>Aktif</option>
        <option value={false}>Nonaktif</option>
      </select>
    </div>
  </form>
  {#if galat}<div class="note note--danger mt-8" role="alert">{galat}</div>{/if}
  {#snippet footer()}
    <button class="btn" type="button" onclick={() => (terbuka = false)} disabled={menyimpan}>Batal</button>
    <button class="btn btn--primary" type="submit" form="unit-form" disabled={menyimpan}>{menyimpan ? 'Menyimpan…' : 'Simpan unit'}</button>
  {/snippet}
</Modal>

<style>
  .cari { flex: 1 1 220px; max-width: 320px; }
  .saring { flex: 0 1 220px; }
  .nama { min-width: 200px; }
  .peringatan { color: var(--warning-strong, inherit); font-weight: 600; }
</style>

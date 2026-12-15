<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { belumDiperiksa, bolehKelolaOpname, persenOpname, selisihButir, terikatSkpd } from '$lib/opname'
  import { KONDISI_LABEL } from '$lib/types'
  import type { HasilOpname, Kondisi, OpnameDetail, OpnameItem, OpnamePeriksa } from '$lib/types'
  import { formatDate, formatNumber, formatRupiah } from '$lib/utils/format'
  import Modal from '$lib/components/Modal.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'

  let { id, onback, onberubah }: { id: string; onback: () => void; onberubah: () => void } = $props()

  const KONDISI = Object.keys(KONDISI_LABEL) as Kondisi[]
  const HALAMAN = 50

  let sesi = $state<OpnameDetail | null>(null)
  let galat = $state('')
  let memuat = $state(true)
  let sibuk = $state(false)
  let tampil = $state<'semua' | 'belum' | 'selisih'>('belum')
  let batas = $state(HALAMAN)
  let konfirmasi = $state(false)

  let temuanNama = $state('')
  let temuanRuangan = $state('')
  let temuanKondisi = $state<Kondisi>('BAIK')
  let temuanCatatan = $state('')

  const pesan = (err: unknown) => (err as { messageForUser?: string }).messageForUser ?? 'Permintaan gagal diproses.'

  const bisaUbah = $derived(
    !!sesi &&
      sesi.status === 'BERJALAN' &&
      bolehKelolaOpname(auth.user?.role) &&
      (!terikatSkpd(auth.user?.role) || auth.user?.skpdNama === sesi.skpdNama),
  )
  const persen = $derived(sesi ? persenOpname(sesi) : 0)
  const sisa = $derived(sesi ? belumDiperiksa(sesi.items) : 0)

  const terfilter = $derived.by(() => {
    if (!sesi) return []
    if (tampil === 'belum') return sesi.items.filter((b) => b.hasil === null)
    if (tampil === 'selisih') {
      return sesi.items.filter((b) => {
        const s = selisihButir(b)
        return s.hilang || s.kondisiBeda || s.ruanganBeda
      })
    }
    return sesi.items
  })

  onMount(async () => {
    try {
      sesi = await api.inventory.opnameDetail(id)
      if (sesi.status === 'SELESAI') tampil = 'selisih'
    } catch (err) {
      galat = pesan(err)
    } finally {
      memuat = false
    }
  })

  /** Jalankan satu perubahan ke server dan ganti keadaan sesi dengan hasilnya. */
  const jalankan = async (kerja: () => Promise<OpnameDetail>, sukses?: string) => {
    if (sibuk) return
    sibuk = true
    try {
      sesi = await kerja()
      onberubah()
      if (sukses) toast.success(sukses)
    } catch (err) {
      toast.error(pesan(err))
    } finally {
      sibuk = false
    }
  }

  const periksa = (butir: OpnameItem, ubah: Partial<OpnamePeriksa>) =>
    jalankan(() =>
      api.inventory.periksa(id, butir.assetId, {
        hasil: butir.hasil,
        kondisiFisik: butir.kondisiFisik,
        ruanganFisik: butir.ruanganFisik,
        catatan: butir.catatan,
        ...ubah,
      }),
    )

  const tandai = (butir: OpnameItem, hasil: HasilOpname | null) => periksa(butir, { hasil })

  const tambahTemuan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!temuanNama.trim() || !temuanRuangan.trim()) {
      toast.error('Nama barang dan ruangan wajib diisi.')
      return
    }
    await jalankan(
      () => api.inventory.tambahTemuan(id, { nama: temuanNama, ruangan: temuanRuangan, kondisi: temuanKondisi, catatan: temuanCatatan }),
      'Temuan dicatat.',
    )
    temuanNama = temuanCatatan = ''
  }

  const selesaikan = async () => {
    konfirmasi = false
    await jalankan(() => api.inventory.selesaikan(id), 'Opname selesai dan hasilnya sudah diterapkan ke data aset.')
  }
</script>

<div class="row row--between gap-8 row--wrap mb-16">
  <button class="btn btn--sm" onclick={onback}><Icon name="arrowLeft" size={15} /> Kembali ke daftar</button>
  {#if sesi && bisaUbah}
    <div class="row gap-8">
      <button class="btn btn--sm" onclick={() => jalankan(() => api.inventory.tandaiSesuai(id), 'Barang yang belum diperiksa ditandai ditemukan dan sesuai.')} disabled={sibuk || sisa === 0}>
        Tandai sisanya sesuai
      </button>
      <button class="btn btn--sm btn--primary" onclick={() => (konfirmasi = true)} disabled={sibuk || sisa > 0}>
        Selesaikan opname
      </button>
    </div>
  {/if}
</div>

{#if galat}
  <div class="note note--danger" role="alert"><Icon name="alert" /><div class="grow">{galat}</div></div>
{:else if memuat || !sesi}
  <p role="status">Memuat sesi opname…</p>
{:else}
  <div class="card mb-16">
    <div class="card__head">
      <div>
        <h2 class="card__title">{sesi.nomor}</h2>
        <div class="text-sm text-muted">
          {sesi.skpdNama} · {sesi.periode} · {sesi.ruangan ?? 'Seluruh SKPD'}
        </div>
      </div>
      <StatusBadge status={sesi.status} size="sm" />
    </div>
    <div class="card__body">
      <div class="row gap-8 mb-16">
        <div class="progress grow" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={persen} aria-label="Progres pemeriksaan">
          <div class="progress__bar" class:progress__bar--success={persen === 100} style="width:{persen}%"></div>
        </div>
        <span class="text-sm nowrap">{persen}% · {formatNumber(sesi.sudahDicek)} dari {formatNumber(sesi.totalAset)}</span>
      </div>
      <dl class="rincian">
        <dt>Ditemukan</dt><dd>{formatNumber(sesi.ditemukan)}</dd>
        <dt>Tidak ditemukan</dt><dd>{formatNumber(sesi.tidakDitemukan)}, senilai {formatRupiah(-sesi.selisihNilai)}</dd>
        <dt>Kondisi berbeda</dt><dd>{formatNumber(sesi.kondisiBerbeda)}</dd>
        <dt>Ruangan berbeda</dt><dd>{formatNumber(sesi.ruanganBerbeda)}</dd>
        <dt>Barang belum tercatat</dt><dd>{formatNumber(sesi.jumlahTemuan)}</dd>
        <dt>Tenggat</dt><dd>{formatDate(sesi.deadline)}</dd>
        {#if sesi.selesaiPada}<dt>Selesai</dt><dd>{formatDate(sesi.selesaiPada)}</dd>{/if}
      </dl>
    </div>
  </div>

  <div class="card mb-16">
    <div class="card__head">
      <h2 class="card__title">Pemeriksaan barang</h2>
      <label class="row gap-8">
        <span class="text-sm">Tampilkan</span>
        <select class="select" bind:value={tampil} onchange={() => (batas = HALAMAN)} aria-label="Filter barang">
          <option value="belum">Belum diperiksa ({sisa})</option>
          <option value="selisih">Ada selisih</option>
          <option value="semua">Semua ({sesi.items.length})</option>
        </select>
      </label>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Barang</th>
            <th>Tercatat</th>
            <th>Hasil</th>
            <th>Kondisi fisik</th>
            <th>Ruangan fisik</th>
            <th>Catatan</th>
          </tr>
        </thead>
        <tbody>
          {#each terfilter.slice(0, batas) as butir (butir.assetId)}
            {@const s = selisihButir(butir)}
            <tr>
              <td>
                <div class="primary">{butir.nama}</div>
                <div class="text-xs mono" title={butir.kodeRegister}>{registerRingkas(butir.kodeRegister)}</div>
              </td>
              <td class="text-sm">{butir.ruanganTercatat}<br />{KONDISI_LABEL[butir.kondisiTercatat]}</td>
              <td class="nowrap">
                {#if bisaUbah}
                  <div class="row gap-8">
                    <button class="btn btn--sm" class:btn--primary={butir.hasil === 'DITEMUKAN'} aria-pressed={butir.hasil === 'DITEMUKAN'} disabled={sibuk} onclick={() => tandai(butir, 'DITEMUKAN')}>Ada</button>
                    <button class="btn btn--sm" class:btn--primary={butir.hasil === 'TIDAK_DITEMUKAN'} aria-pressed={butir.hasil === 'TIDAK_DITEMUKAN'} disabled={sibuk} onclick={() => tandai(butir, 'TIDAK_DITEMUKAN')}>Tidak ada</button>
                    {#if butir.hasil}<button class="btn btn--sm btn--ghost" disabled={sibuk} onclick={() => tandai(butir, null)}>Ulangi</button>{/if}
                  </div>
                {:else}
                  {butir.hasil === 'DITEMUKAN' ? 'Ditemukan' : butir.hasil === 'TIDAK_DITEMUKAN' ? 'Tidak ditemukan' : 'Belum diperiksa'}
                {/if}
              </td>
              <td>
                {#if butir.hasil === 'DITEMUKAN'}
                  {#if bisaUbah}
                    <select class="select" aria-label="Kondisi fisik {butir.nama}" value={butir.kondisiFisik} disabled={sibuk} onchange={(e) => periksa(butir, { kondisiFisik: e.currentTarget.value as Kondisi })}>
                      {#each KONDISI as k (k)}<option value={k}>{KONDISI_LABEL[k]}</option>{/each}
                    </select>
                  {:else}{KONDISI_LABEL[butir.kondisiFisik ?? butir.kondisiTercatat]}{/if}
                  {#if s.kondisiBeda}<div class="text-xs" style="color:var(--warning)">Berbeda dari catatan</div>{/if}
                {:else}-{/if}
              </td>
              <td>
                {#if butir.hasil === 'DITEMUKAN'}
                  {#if bisaUbah}
                    <input class="input" aria-label="Ruangan fisik {butir.nama}" value={butir.ruanganFisik} disabled={sibuk} onchange={(e) => periksa(butir, { ruanganFisik: e.currentTarget.value })} />
                  {:else}{butir.ruanganFisik ?? butir.ruanganTercatat}{/if}
                  {#if s.ruanganBeda}<div class="text-xs" style="color:var(--warning)">Berpindah ruangan</div>{/if}
                {:else}-{/if}
              </td>
              <td>
                {#if bisaUbah && butir.hasil}
                  <input class="input" aria-label="Catatan {butir.nama}" value={butir.catatan ?? ''} disabled={sibuk} onchange={(e) => periksa(butir, { catatan: e.currentTarget.value })} />
                {:else}{butir.catatan ?? '-'}{/if}
              </td>
            </tr>
          {:else}
            <tr><td colspan="6" class="text-center text-muted">Tidak ada barang pada tampilan ini.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if terfilter.length > batas}
      <div class="card__body">
        <button class="btn btn--sm" onclick={() => (batas += HALAMAN)}>Tampilkan {Math.min(HALAMAN, terfilter.length - batas)} lagi (sisa {terfilter.length - batas})</button>
      </div>
    {/if}
  </div>

  <div class="card">
    <div class="card__head"><h2 class="card__title">Barang ditemukan yang belum tercatat</h2></div>
    <div class="card__body">
      {#if sesi.temuan.length}
        <ul class="daftar mb-16">
          {#each sesi.temuan as t (t.id)}
            <li class="row row--between gap-8">
              <span>{t.nama}, {t.ruangan}, {KONDISI_LABEL[t.kondisi]}{t.catatan ? `. ${t.catatan}` : ''}</span>
              {#if bisaUbah}
                <button class="btn btn--sm btn--ghost" disabled={sibuk} onclick={() => jalankan(() => api.inventory.hapusTemuan(id, t.id))}>Hapus</button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-sm text-muted mb-16">Belum ada. Catat barang yang ada secara fisik tetapi tidak ada dalam daftar. Barang ini tidak otomatis menjadi aset; Pengurus Barang mendaftarkannya lewat Data Aset.</p>
      {/if}
      {#if bisaUbah}
        <form class="row gap-8 row--wrap" onsubmit={tambahTemuan} novalidate>
          <input class="input" aria-label="Nama barang" placeholder="Nama barang" bind:value={temuanNama} />
          <input class="input" aria-label="Ruangan" placeholder="Ruangan" bind:value={temuanRuangan} />
          <select class="select" aria-label="Kondisi" bind:value={temuanKondisi}>
            {#each KONDISI as k (k)}<option value={k}>{KONDISI_LABEL[k]}</option>{/each}
          </select>
          <input class="input grow" aria-label="Catatan" placeholder="Catatan" bind:value={temuanCatatan} />
          <button class="btn" type="submit" disabled={sibuk}>Catat temuan</button>
        </form>
      {/if}
    </div>
  </div>
{/if}

<Modal open={konfirmasi} title="Selesaikan opname?" subtitle="Hasil pemeriksaan diterapkan ke data aset" onclose={() => (konfirmasi = false)}>
  {#if sesi}
    <ul class="daftar">
      <li>Kondisi {formatNumber(sesi.kondisiBerbeda)} barang diubah sesuai kondisi fisik.</li>
      <li>Ruangan {formatNumber(sesi.ruanganBerbeda)} barang diubah sesuai lokasi fisik.</li>
      <li>{formatNumber(sesi.tidakDitemukan)} barang ditandai tidak ditemukan. Statusnya tidak berubah; tindak lanjutnya lewat Penghapusan.</li>
      <li>Nilai buku dan penyusutan tidak berubah.</li>
    </ul>
    <p class="mt-16">Setelah selesai, sesi tidak bisa diubah lagi.</p>
  {/if}
  {#snippet footer()}
    <button class="btn" type="button" onclick={() => (konfirmasi = false)}>Batal</button>
    <button class="btn btn--primary" type="button" onclick={selesaikan}>Selesaikan</button>
  {/snippet}
</Modal>

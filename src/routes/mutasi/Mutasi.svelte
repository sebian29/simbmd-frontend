<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { router } from '$lib/router.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { ROLE_LABEL, type Asset, type MutasiBarang, type PersetujuanAksi } from '$lib/types'
  import { aksiMutasi, MUTASI_JENIS_LABEL } from '$lib/mutasi'
  import { formatDate, formatDateTime, formatRupiah } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import MutasiForm from '$lib/components/MutasiForm.svelte'

  let daftar = $state<MutasiBarang[]>([])
  let loading = $state(true)
  let error = $state('')
  let formOpen = $state(false)
  let asetAwal = $state<Asset | null>(null)
  let terpilih = $state<MutasiBarang | null>(null)
  let catatan = $state('')
  let galat = $state('')
  let saving = $state(false)

  const STATUS: Record<MutasiBarang['status'], { label: string; kelas: string }> = {
    DIAJUKAN: { label: 'Menunggu verifikasi', kelas: 'badge--outline' },
    DIVERIFIKASI: { label: 'Menunggu penerimaan', kelas: 'badge--brand' },
    SELESAI: { label: 'Selesai', kelas: 'badge--success' },
    DITOLAK: { label: 'Ditolak', kelas: 'badge--danger' },
  }
  const LABEL_AKSI: Record<PersetujuanAksi, string> = {
    AJUKAN: 'Dicatat', VERIFIKASI: 'Diverifikasi', SETUJUI: 'Disetujui penerima', TOLAK: 'Ditolak',
  }

  const bolehAjukan = $derived(auth.hasRole('PENGURUS_BARANG', 'SUPER_ADMIN'))
  const tindakan = $derived(terpilih ? aksiMutasi(auth.user, terpilih) : [])

  const pesan = (err: unknown) => (err as { messageForUser?: string }).messageForUser ?? 'Permintaan gagal diproses.'
  const ringkasAset = (m: MutasiBarang) =>
    m.aset.length === 1 ? m.aset[0].assetNama : `${m.aset[0].assetNama} dan ${m.aset.length - 1} barang lain`
  const tempat = (p: { lokasiNama: string; ruangan?: string }) => [p.lokasiNama, p.ruangan].filter(Boolean).join(', ')

  const muat = async () => {
    loading = true
    error = ''
    try {
      daftar = [...(await api.mutasi.list())]
    } catch (err) {
      error = pesan(err)
    } finally {
      loading = false
    }
  }

  const bukaForm = (aset: Asset | null = null) => {
    asetAwal = aset
    formOpen = true
  }

  const buka = (item: MutasiBarang) => {
    terpilih = item
    catatan = ''
    galat = ''
  }

  const tindak = async (aksi: PersetujuanAksi) => {
    if (!terpilih) return
    if (aksi === 'TOLAK' && !catatan.trim()) {
      galat = 'Isi alasan penolakan pada catatan.'
      return
    }
    saving = true
    galat = ''
    try {
      const hasil = await api.mutasi.tindak(terpilih.id, aksi, catatan)
      toast.success(
        hasil.status === 'SELESAI' ? 'Disetujui. Barang sudah pindah ke SKPD penerima.'
          : hasil.status === 'DITOLAK' ? 'Mutasi ditolak.'
          : 'Terverifikasi dan diteruskan ke Kepala SKPD penerima.',
      )
      terpilih = null
      await muat()
    } catch (err) {
      galat = pesan(err)
    } finally {
      saving = false
    }
  }

  onMount(async () => {
    const asetId = router.query.aset
    await muat()
    if (!asetId || !bolehAjukan) return
    try {
      bukaForm(await api.assets.get(String(asetId)))
    } catch (err) {
      toast.error(pesan(err))
    }
  })
</script>

<PageHeader
  title="Mutasi Barang"
  subtitle="Perpindahan barang antar SKPD, lokasi, dan ruangan"
  icon="activity"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Mutasi Barang' }]}
>
  {#if bolehAjukan}
    <button type="button" class="btn btn--primary btn--sm" onclick={() => bukaForm()}>
      <Icon name="plus" size={15} /> Catat mutasi
    </button>
  {/if}
</PageHeader>

{#if loading}
  <div class="card card__body" aria-busy="true">
    <div class="skeleton" style="height:20px;width:40%"></div>
    <div class="skeleton mt-16" style="height:120px"></div>
  </div>
{:else if error}
  <div class="note note--danger" role="alert">
    <Icon name="alert" /><div class="grow">{error}</div>
    <button type="button" class="btn" onclick={muat}>Coba lagi</button>
  </div>
{:else if !daftar.length}
  <div class="empty card">
    <div class="empty__title">Belum ada mutasi barang</div>
    <div class="empty__desc">
      {bolehAjukan ? 'Catat dari tombol Catat mutasi atau dari halaman detail aset.' : 'Mutasi yang diajukan Pengurus Barang akan muncul di sini.'}
    </div>
  </div>
{:else}
  <ul class="daftar">
    {#each daftar as item (item.id)}
      <li class="card card__body">
        <div class="grow">
          <div class="row gap-8 row--wrap">
            <strong>{ringkasAset(item)}</strong>
            <span class="badge {STATUS[item.status].kelas}">{STATUS[item.status].label}</span>
          </div>
          <div class="text-sm text-muted">{item.nomor}, {MUTASI_JENIS_LABEL[item.jenis]}, {formatDate(item.tanggal)}</div>
          <div class="text-sm">
            {item.jenis === 'ANTAR_SKPD'
              ? `${item.asalSkpdNama} ke ${item.tujuan.skpdNama}`
              : `${item.asalSkpdNama}: pindah ke ${tempat(item.tujuan)}`}
          </div>
        </div>
        <button type="button" class="btn" onclick={() => buka(item)}>
          {aksiMutasi(auth.user, item).length ? 'Tinjau' : 'Rincian'}
        </button>
      </li>
    {/each}
  </ul>
{/if}

{#if formOpen}
  <MutasiForm {asetAwal} onclose={() => (formOpen = false)} onsaved={() => { formOpen = false; void muat() }} />
{/if}

<Modal open={Boolean(terpilih)} wide title={terpilih?.nomor ?? ''} subtitle={terpilih ? MUTASI_JENIS_LABEL[terpilih.jenis] : ''} onclose={() => (terpilih = null)}>
  {#if terpilih}
    <div class="gulir">
      <table class="table table--compact">
        <thead><tr><th scope="col">Barang</th><th scope="col">Asal</th><th scope="col" class="text-right">Nilai perolehan</th></tr></thead>
        <tbody>
          {#each terpilih.aset as a (a.assetId)}
            <tr>
              <th scope="row"><a href={`#/aset/${a.assetId}`}>{a.assetNama}</a><br /><span class="text-xs text-muted mono" title={a.kodeRegister}>{registerRingkas(a.kodeRegister)}</span></th>
              <td>{tempat(a.asal)}</td>
              <td class="text-right">{formatRupiah(a.nilaiPerolehan)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <dl class="rincian mt-16">
      <dt>SKPD asal</dt><dd>{terpilih.asalSkpdNama}</dd>
      <dt>SKPD tujuan</dt><dd>{terpilih.tujuan.skpdNama}</dd>
      <dt>Lokasi tujuan</dt><dd>{tempat(terpilih.tujuan)}</dd>
      <dt>Penanggung jawab</dt><dd>{terpilih.tujuan.penanggungJawab ?? '-'}</dd>
      <dt>Nomor dokumen</dt><dd>{terpilih.dokumenNomor ?? '-'}</dd>
      <dt>Tanggal</dt><dd>{formatDate(terpilih.tanggal)}</dd>
      <dt>Alasan</dt><dd>{terpilih.alasan}</dd>
    </dl>
    <h3 class="card__title mt-16">Riwayat</h3>
    <ol>
      {#each terpilih.riwayat as r (r.aksi)}
        <li>{LABEL_AKSI[r.aksi]}: {r.oleh} ({ROLE_LABEL[r.role]}), {formatDateTime(r.at)}{r.catatan ? `. ${r.catatan}` : ''}</li>
      {/each}
    </ol>
    {#if tindakan.length}
      <label class="field mt-16">
        <span class="field__label">Catatan (wajib bila menolak)</span>
        <textarea class="textarea" rows="2" bind:value={catatan}></textarea>
      </label>
    {:else if terpilih.status === 'DIAJUKAN' || terpilih.status === 'DIVERIFIKASI'}
      <p class="note mt-16">
        Menunggu {terpilih.status === 'DIAJUKAN' ? 'verifikasi Admin BMD' : 'persetujuan Kepala SKPD penerima'}.
      </p>
    {/if}
    {#if galat}<p class="field__error" role="alert">{galat}</p>{/if}
  {/if}
  {#snippet footer()}
    <button type="button" class="btn" onclick={() => (terpilih = null)}>Tutup</button>
    {#if tindakan.includes('TOLAK')}
      <button type="button" class="btn btn--danger-soft" disabled={saving} onclick={() => tindak('TOLAK')}>Tolak</button>
      <button type="button" class="btn btn--primary" disabled={saving} onclick={() => tindak(tindakan[0])}>
        {tindakan[0] === 'VERIFIKASI' ? 'Verifikasi' : 'Setujui dan pindahkan'}
      </button>
    {/if}
  {/snippet}
</Modal>

<style>
  .daftar { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .daftar > li.card { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .daftar .grow { min-width: 220px; }
  .rincian { display: grid; grid-template-columns: minmax(110px, max-content) minmax(0, 1fr); gap: 4px 12px; margin: 0; }
  .rincian dt { color: var(--text-2); }
  .rincian dd { margin: 0; overflow-wrap: anywhere; }
  .gulir { overflow-x: auto; }
</style>

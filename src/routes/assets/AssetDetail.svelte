<script lang="ts">
  import { JENIS_DOKUMEN_LABEL } from '$lib/types'
  import { RINCIAN_KIB, rincianTerisi } from '$lib/aset-field'
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { router } from '$lib/router.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { Asset, AssetDocument, AssetMutation } from '$lib/types'
  import {
    KIB_REF,
    KONDISI_LABEL,
    STATUS_LABEL,
    CARA_PEROLEHAN_LABEL,
    KOMPTABILITAS_LABEL,
    NILAI_KOMPONEN_KEYS,
    NILAI_KOMPONEN_LABEL,
  } from '$lib/types'
  import { formatRupiah, formatRupiahCompact, formatDate, formatDateTime, formatNumber, formatPercent, formatBytes, titleCase } from '$lib/utils/format'
  import type { IconName } from '$lib/components/icons'
  import Icon from '$lib/components/Icon.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import KibBadge from '$lib/components/KibBadge.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import LocationPicker from '$lib/components/LocationPicker.svelte'
  import PermendagriKibReport from '$lib/components/PermendagriKibReport.svelte'
  import { jadwalPenyusutan, posisiPenyusutan, teksMasa } from '$lib/penyusutan'

  let { id }: { id: string } = $props()

  let asset = $state<Asset | null>(null)
  let mutations = $state<AssetMutation[]>([])
  let loading = $state(true)
  let error = $state('')
  let tab = $state<'ringkasan' | 'nilai' | 'mutasi' | 'dokumen'>('ringkasan')
  let showDelete = $state(false)
  let showPrint = $state(false)
  let busy = $state(false)
  let previewFoto = $state<AssetDocument | null>(null)

  const fotoList = $derived((asset?.dokumen ?? []).filter((doc) => doc.jenis === 'FOTO' && doc.url))
  const dokumenLain = $derived((asset?.dokumen ?? []).filter((doc) => doc.jenis !== 'FOTO'))

  const komponenList = $derived.by(() => {
    if (!asset) return []
    const komponen = asset.komponenNilai
      ? { ...asset.komponenNilai }
      : { hargaBeli: asset.nilaiPerolehan, pengiriman: 0, penyiapan: 0, pengujian: 0, profesional: 0, administrasi: 0, lainnya: 0 }
    return NILAI_KOMPONEN_KEYS
      .map((key) => ({ key, label: NILAI_KOMPONEN_LABEL[key], nilai: komponen[key] }))
      .filter((row) => row.nilai > 0)
  })

  const KIB_ICON: Record<string, IconName> = {
    A: 'mapPin', B: 'box', C: 'building', D: 'truck', E: 'book', F: 'wrench', G: 'file',
  }

  const load = async () => {
    loading = true
    error = ''
    try {
      const [detail, history] = await Promise.all([
        api.assets.get(id),
        api.assets.mutations(id),
      ])
      asset = detail
      mutations = history
    } catch (err) {
      error = (err as { messageForUser?: string; message?: string }).messageForUser
        ?? (err as Error).message
        ?? 'Gagal memuat detail aset.'
    } finally {
      loading = false
    }
  }

  onMount(load)

  const penyusutanPersen = $derived(
    asset && asset.nilaiPerolehan > 0
      ? Math.min(100, Math.round((asset.akumulasiPenyusutan / asset.nilaiPerolehan) * 100))
      : 0,
  )

  // Sepuluh tahun di sekitar tahun berjalan.
  const jadwal = $derived.by(() => {
    if (!asset) return []
    const semua = jadwalPenyusutan(asset)
    const kini = semua.findIndex((b) => b.tahun >= new Date().getFullYear())
    let mulai = Math.max(0, Math.min((kini < 0 ? semua.length : kini) - 3, semua.length - 10))
    let akhir = mulai + 10
    // Tahun yang memuat pemeliharaan atau perubahan umur selalu ikut tampil.
    semua.forEach((b, i) => {
      if (!b.kejadian.length) return
      mulai = Math.min(mulai, i)
      akhir = Math.max(akhir, i + 1)
    })
    return semua.slice(mulai, akhir)
  })
  const adaKejadian = $derived(jadwal.some((b) => b.kejadian.length > 0))
  const susutKini = $derived(asset ? posisiPenyusutan(asset, new Date()) : null)

  const nilaiPemeliharaan = $derived(asset?.nilaiPemeliharaan ?? 0)
  const nilaiAwal = $derived(asset ? asset.nilaiPerolehan - nilaiPemeliharaan : 0)
  const riwayatPemeliharaan = $derived(mutations.filter((m) => m.jenis === 'PEMELIHARAAN'))

  const remove = async () => {
    if (!asset) return
    busy = true
    try {
      await api.assets.remove(asset.id)
      toast.success(`Aset "${asset.nama}" telah dihapus.`)
      router.navigate('/aset', { replace: true })
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal menghapus aset.')
    } finally {
      busy = false
    }
  }

  const unduhDokumen = (nama: string) => {
    toast.info(`Berkas "${nama}" akan diunduh dari penyimpanan dokumen.`, 'Unduhan')
  }
</script>

<div class="page-head">
  <div>
    <nav class="breadcrumb">
      <a href="#/">Beranda</a><span class="breadcrumb__sep">/</span>
      <a href="#/aset">Data Aset</a><span class="breadcrumb__sep">/</span>
      <span>Detail</span>
    </nav>
    <div class="row gap-12">
      <a class="btn btn--ghost btn--icon btn--sm" href="#/aset" aria-label="Kembali">
        <Icon name="arrowLeft" size={17} />
      </a>
      <h1 style="font-size:1.35rem">{asset?.nama ?? 'Detail Aset'}</h1>
      {#if asset}<KibBadge kib={asset.kib} />{/if}
    </div>
  </div>
  {#if asset}
    <div class="page-head__actions">
      <button class="btn btn--sm" onclick={() => (showPrint = true)}>
        <Icon name="printer" size={15} /> Cetak
      </button>
      {#if asset.posReklasifikasi !== 'BERSEJARAH'}
        <a class="btn btn--sm" href={`#/aset/${asset.id}/ubah`}>
          <Icon name="edit" size={15} /> Ubah
        </a>
      {/if}
      <a class="btn btn--sm" href={`#/label-aset?aset=${asset.id}`}>
        <Icon name="printer" size={15} /> Label
      </a>
      <a class="btn btn--sm" href={`#/mutasi?aset=${asset.id}`}>
        <Icon name="activity" size={15} /> Mutasi
      </a>
      <a class="btn btn--sm" href={`#/reklasifikasi?aset=${asset.id}`}>
        <Icon name="sliders" size={15} /> Reklasifikasi
      </a>
      <button class="btn btn--sm btn--danger-soft" onclick={() => (showDelete = true)}>
        <Icon name="trash" size={15} /> Hapus
      </button>
    </div>
  {/if}
</div>

{#if loading}
  <div class="card card__body">
    <div class="skeleton" style="height:70px"></div>
    <div class="skeleton mt-16" style="height:16px;width:40%"></div>
    <div class="skeleton mt-8" style="height:16px;width:60%"></div>
  </div>
{:else if error}
  <div class="note note--danger">
    <Icon name="alert" />
    <div class="grow">{error}</div>
    <button class="btn btn--sm" onclick={load}>Coba lagi</button>
  </div>
{:else if asset}
  <div class="detail-hero mb-16">
    <div class="detail-hero__thumb" class:detail-hero__thumb--foto={Boolean(asset.fotoUrl)}>
      {#if asset.fotoUrl}
        <img src={asset.fotoUrl} alt={`Foto ${asset.nama}`} />
      {:else}
        <Icon name={KIB_ICON[asset.kib] ?? 'box'} size={30} />
      {/if}
    </div>
    <div class="grow">
      <div class="row gap-8 row--wrap">
        <StatusBadge status={asset.kondisi} />
        <StatusBadge status={asset.status} />
        {#if asset.posReklasifikasi}
          <span class="badge badge--outline">{asset.posReklasifikasi === 'BERSEJARAH' ? 'Daftar Barang Bersejarah' : 'Aset Lainnya'}</span>
        {/if}
        <span class="badge badge--outline">{KIB_REF[asset.kib].singkat} · {KIB_REF[asset.kib].nama}</span>
        {#if asset.komptabilitas}
          <span
            class="badge"
            class:badge--brand={asset.komptabilitas === 'INTRAKOMPTABEL'}
            class:badge--purple={asset.komptabilitas === 'EKSTRAKOMPTABEL'}
          >
            {KOMPTABILITAS_LABEL[asset.komptabilitas]}
          </span>
        {/if}
      </div>
      <div class="row gap-16 row--wrap text-sm text-muted mt-8">
        <span class="mono" style="min-width:0;overflow-wrap:anywhere">{asset.kodeRegister}</span>
        {#if asset.nibar && asset.nibar !== asset.kodeRegister}<span style="min-width:0;overflow-wrap:anywhere">NIBAR {asset.nibar}</span>{/if}
        <span>{asset.skpdNama}</span>
      </div>
    </div>
    <div class="text-right hide-sm">
      <div class="text-xs text-muted">Nilai Buku</div>
      <div class="strong" style="font-size:18px">{formatRupiah(asset.nilaiBuku)}</div>
      <div class="text-xs text-muted">dari {formatRupiah(asset.nilaiPerolehan)}</div>
    </div>
  </div>

  <div class="card">
    <div class="tabs" style="padding:0 8px">
      <button class="tab" class:is-active={tab === 'ringkasan'} onclick={() => (tab = 'ringkasan')}>
        <Icon name="file" size={15} /> Ringkasan
      </button>
      <button class="tab" class:is-active={tab === 'nilai'} onclick={() => (tab = 'nilai')}>
        <Icon name="coins" size={15} /> Nilai &amp; Penyusutan
      </button>
      <button class="tab" class:is-active={tab === 'mutasi'} onclick={() => (tab = 'mutasi')}>
        <Icon name="activity" size={15} /> Mutasi
        <span class="tab__count">{mutations.length}</span>
      </button>
      <button class="tab" class:is-active={tab === 'dokumen'} onclick={() => (tab = 'dokumen')}>
        <Icon name="archive" size={15} /> Dokumen
        <span class="tab__count">{asset.dokumen?.length ?? 0}</span>
      </button>
    </div>

    <div class="card__body tab-panel">
      {#if tab === 'ringkasan'}
        <div class="section-title">Identitas Aset</div>
        <div class="kv mb-24">
          <div class="kv__item"><div class="kv__label">Kode Register</div><div class="kv__value mono">{asset.kodeRegister}</div></div>
          <div class="kv__item"><div class="kv__label">Kode Label</div><div class="kv__value mono">{asset.kodeLabel ?? '-'}</div></div>
          <div class="kv__item"><div class="kv__label">NIBAR</div><div class="kv__value mono">{asset.nibar ?? '-'}</div></div>
          <div class="kv__item"><div class="kv__label">Golongan</div><div class="kv__value mono">{asset.golongan}</div></div>
          <div class="kv__item"><div class="kv__label">Jenis Barang</div><div class="kv__value">{asset.jenis}</div></div>
          <div class="kv__item"><div class="kv__label">KIB</div><div class="kv__value">{KIB_REF[asset.kib].singkat}: {KIB_REF[asset.kib].nama}</div></div>
          {#if asset.spesifikasi}
            <div class="kv__item" style="grid-column:span 2"><div class="kv__label">Spesifikasi</div><div class="kv__value">{asset.spesifikasi}</div></div>
          {/if}
          {#each rincianTerisi(asset) as [label, nilai] (label)}
            <div class="kv__item"><div class="kv__label">{label}</div><div class="kv__value">{nilai}</div></div>
          {/each}
          {#if asset.luas && !RINCIAN_KIB[asset.kib].some((f) => f.key === 'luas')}
            <div class="kv__item"><div class="kv__label">Luas</div><div class="kv__value">{formatNumber(asset.luas)} {asset.satuanLuas ?? 'm²'}</div></div>
          {/if}
        </div>

        <hr class="divider mb-24" />

        <div class="section-title">Pengguna &amp; Lokasi</div>
        <div class="kv mb-24">
          <div class="kv__item"><div class="kv__label">SKPD Pengguna</div><div class="kv__value">{asset.skpdNama}</div></div>
          <div class="kv__item"><div class="kv__label">Unit Kerja</div><div class="kv__value">{asset.unitKerja}</div></div>
          <div class="kv__item"><div class="kv__label">Lokasi</div><div class="kv__value">{asset.lokasiNama}</div></div>
          <div class="kv__item"><div class="kv__label">Ruangan</div><div class="kv__value">{asset.ruangan ?? '-'}</div></div>
          <div class="kv__item" style="grid-column:span 2"><div class="kv__label">Alamat</div><div class="kv__value">{asset.alamat ?? '-'}</div></div>
          <div class="kv__item"><div class="kv__label">Pengurus Barang</div><div class="kv__value">{asset.pengurusBarang ?? '-'}</div></div>
          <div class="kv__item"><div class="kv__label">Penanggung Jawab</div><div class="kv__value">{asset.penanggungJawab ?? '-'}</div></div>
          {#if asset.koordinat}
            <div class="kv__item" style="grid-column:span 2">
              <div class="kv__label">Koordinat GPS</div>
              <div class="kv__value mono row gap-8 row--wrap" style="align-items:center">
                <span>{asset.koordinat.lat.toFixed(6)}, {asset.koordinat.lng.toFixed(6)}</span>
                <a
                  class="btn btn--xs btn--ghost"
                  href={`https://www.google.com/maps?q=${asset.koordinat.lat},${asset.koordinat.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka titik koordinat di Google Maps"
                >
                  <Icon name="external" size={13} /> Google Maps
                </a>
                <a
                  class="btn btn--xs btn--ghost"
                  href={`https://www.openstreetmap.org/?mlat=${asset.koordinat.lat}&mlon=${asset.koordinat.lng}#map=17/${asset.koordinat.lat}/${asset.koordinat.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka titik koordinat di OpenStreetMap"
                >
                  <Icon name="map" size={13} /> OpenStreetMap
                </a>
              </div>
            </div>
          {/if}
        </div>

        {#if asset.koordinat}
          <div class="mb-24">
            <div class="text-xs text-muted mb-8" style="font-weight:600">Peta Lokasi Aset</div>
            <LocationPicker
              readonly={true}
              latitude={asset.koordinat.lat}
              longitude={asset.koordinat.lng}
              address={asset.alamat}
              height="250px"
            />
          </div>
        {/if}

        <hr class="divider mb-24" />

        <div class="section-title">Perolehan</div>
        <div class="kv">
          <div class="kv__item"><div class="kv__label">Tanggal Perolehan</div><div class="kv__value">{formatDate(asset.tanggalPerolehan, 'long')}</div></div>
          <div class="kv__item"><div class="kv__label">Tanggal Dokumen (BAST)</div><div class="kv__value">{asset.tanggalDokumen ? formatDate(asset.tanggalDokumen, 'long') : '-'}</div></div>
          <div class="kv__item"><div class="kv__label">Cara Perolehan</div><div class="kv__value">{CARA_PEROLEHAN_LABEL[asset.caraPerolehan]}</div></div>
          <div class="kv__item"><div class="kv__label">Sumber Dana</div><div class="kv__value">{asset.sumberDana}</div></div>
          <div class="kv__item"><div class="kv__label">Nomor Dokumen</div><div class="kv__value mono">{asset.nomorDokumen ?? '-'}</div></div>
          <div class="kv__item"><div class="kv__label">Nilai Perolehan</div><div class="kv__value strong">{formatRupiah(asset.nilaiPerolehan)}</div></div>
          {#if nilaiPemeliharaan > 0}
            <div class="kv__item"><div class="kv__label">Nilai Pemeliharaan</div><div class="kv__value">{formatRupiah(nilaiPemeliharaan)}</div></div>
          {/if}
          <div class="kv__item">
            <div class="kv__label">Komptabilitas</div>
            <div class="kv__value">
              {#if asset.komptabilitas}
                <span
                  class="badge"
                  class:badge--brand={asset.komptabilitas === 'INTRAKOMPTABEL'}
                  class:badge--purple={asset.komptabilitas === 'EKSTRAKOMPTABEL'}
                >
                  {KOMPTABILITAS_LABEL[asset.komptabilitas]}
                </span>
              {:else}
                -
              {/if}
            </div>
          </div>
          <div class="kv__item"><div class="kv__label">Umur Ekonomis</div><div class="kv__value">{asset.umurEkonomis > 0 ? `${asset.umurEkonomis} tahun` : 'Tidak disusutkan'}</div></div>
          <div class="kv__item"><div class="kv__label">Terakhir Diperbarui</div><div class="kv__value">{formatDateTime(asset.updatedAt)}</div></div>
          <div class="kv__item"><div class="kv__label">Diinput Oleh</div><div class="kv__value">{asset.createdBy ?? '-'}</div></div>
        </div>

        {#if asset.spesifikasi}
          <hr class="divider mb-24 mt-24" />
          <div class="section-title">Spesifikasi</div>
          <div class="code-block">{asset.spesifikasi}</div>
        {/if}

        <div class="permendagri-note mt-24">
          <Icon name="shield" size={16} />
          <span>
            Pencatatan aset ini mengikuti kaidah penatausahaan BMD pada Permendagri 47/2021:
            setiap mutasi wajib didukung bukti dan dicatat pada Kartu Inventaris Barang.
          </span>
        </div>
      {:else if tab === 'nilai'}
        <div class="info-grid mb-24">
          <div class="info-tile">
            <div class="info-tile__label">Nilai Perolehan</div>
            <div class="info-tile__value">{formatRupiah(asset.nilaiPerolehan)}</div>
            <div class="info-tile__sub">
              {nilaiPemeliharaan > 0 ? `Awal ${formatRupiah(nilaiAwal)} + pemeliharaan` : 'Harga perolehan tercatat'}
            </div>
          </div>
          <div class="info-tile">
            <div class="info-tile__label">Akumulasi Penyusutan</div>
            <div class="info-tile__value" style="color:var(--warning)">{formatRupiah(asset.akumulasiPenyusutan)}</div>
            <div class="info-tile__sub">{formatPercent(penyusutanPersen)} dari nilai perolehan</div>
          </div>
          <div class="info-tile">
            <div class="info-tile__label">Nilai Buku</div>
            <div class="info-tile__value" style="color:var(--success)">{formatRupiah(asset.nilaiBuku)}</div>
            <div class="info-tile__sub">Per {formatDate(new Date(), 'long')}</div>
          </div>
          <div class="info-tile">
            <div class="info-tile__label">Sisa Masa Manfaat</div>
            <div class="info-tile__value">{susutKini?.sisaBulan ? teksMasa(susutKini.sisaBulan) : 'Habis'}</div>
            <div class="info-tile__sub">
              Umur ekonomis {asset.umurEkonomis} tahun{asset.masaManfaatPemeliharaan ? `, +${asset.masaManfaatPemeliharaan} dari pemeliharaan` : ''}
            </div>
          </div>
        </div>

        <div class="section-title">Rincian Komponen Nilai Perolehan</div>
        <div class="table-wrap mb-24">
          <table class="table table--compact">
            <thead>
              <tr><th>Komponen</th><th class="text-right">Nilai</th></tr>
            </thead>
            <tbody>
              {#each komponenList as row (row.key)}
                <tr>
                  <td>{row.label}</td>
                  <td class="text-right">{formatRupiah(row.nilai)}</td>
                </tr>
              {/each}
              {#if nilaiPemeliharaan > 0}
                <tr>
                  <td class="strong">Nilai perolehan awal</td>
                  <td class="text-right strong">{formatRupiah(nilaiAwal)}</td>
                </tr>
                {#each riwayatPemeliharaan as mutasi (mutasi.id)}
                  <tr>
                    <td>Pemeliharaan {mutasi.keterangan.split(':')[0]} <span class="text-muted">({formatDate(mutasi.tanggal)})</span></td>
                    <td class="text-right">{formatRupiah(mutasi.nilai ?? 0)}</td>
                  </tr>
                {/each}
                <tr>
                  <td class="strong">Nilai pemeliharaan</td>
                  <td class="text-right strong">{formatRupiah(nilaiPemeliharaan)}</td>
                </tr>
              {/if}
              <tr>
                <td class="strong">Total Nilai Perolehan</td>
                <td class="text-right strong">{formatRupiah(asset.nilaiPerolehan)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="row row--between text-sm mb-8">
          <span class="text-2">Progres penyusutan (metode garis lurus)</span>
          <strong>{formatPercent(penyusutanPersen)}</strong>
        </div>
        <div class="progress mb-24">
          <div class="progress__bar" style="width:{penyusutanPersen}%"></div>
        </div>

        {#if jadwal.length}
          <div class="section-title">Jadwal Penyusutan</div>
          <p class="text-sm text-2 mb-8">
            Dihitung per bulan.
            {#if susutKini?.sisaBulan}
              Beban bulan ini {formatRupiah(susutKini.bebanBulanan)}, sisa {teksMasa(susutKini.sisaBulan)}.
            {/if}
            {#if nilaiPemeliharaan > 0 || asset.umurEkonomisDiubahPada}
              Pemeliharaan atau perubahan umur berlaku mulai bulannya; bulan sebelumnya tidak dihitung ulang.
            {/if}
          </p>
          <div class="table-wrap">
            <table class="table table--compact">
              <thead>
                <tr>
                  <th>Tahun</th><th class="text-right">Bulan</th>
                  {#if adaKejadian}<th class="text-right">Nilai Buku Awal</th><th class="text-right">Penambahan</th>{/if}
                  <th class="text-right">Beban Penyusutan</th><th class="text-right">Akumulasi</th><th class="text-right">{adaKejadian ? 'Nilai Buku Akhir' : 'Nilai Buku'}</th>
                </tr>
              </thead>
              <tbody>
                {#each jadwal as row (row.tahun)}
                  <tr>
                    <td class="primary">{row.tahun}</td>
                    <td class="text-right">{row.bulan}</td>
                    {#if adaKejadian}
                      <td class="text-right">{formatRupiah(row.nilaiBukuAwal)}</td>
                      <td class="text-right" class:tambah={row.penambahan > 0}>
                        {row.penambahan > 0 ? `+ ${formatRupiah(row.penambahan)}` : '-'}
                      </td>
                    {/if}
                    <td class="text-right">{formatRupiah(row.beban)}</td>
                    <td class="text-right">{formatRupiah(row.akumulasi)}</td>
                    <td class="text-right strong">{formatRupiah(row.nilaiBuku)}</td>
                  </tr>
                  {#each row.kejadian as k, i (i)}
                    <tr class="kejadian">
                      <td colspan="7">
                        <div>
                          <strong>{formatDate(k.tanggal)} · {k.keterangan ?? (k.nilai > 0 ? 'Pemeliharaan' : 'Perubahan umur ekonomis')}</strong>
                          {#if k.nilai > 0}
                            <span>
                              Nilai buku {formatRupiah(k.bukuSebelum)} + biaya {formatRupiah(k.nilai)} = <strong>{formatRupiah(k.bukuSesudah)}</strong>
                            </span>
                          {/if}
                          <span>
                            Umur ekonomis {k.tambahTahun >= 0 ? '+' : ''}{k.tambahTahun} tahun. Penyusutan per bulan
                            {formatRupiah(k.bebanSebelum)} menjadi {formatRupiah(k.bebanSesudah)}.
                          </span>
                        </div>
                      </td>
                    </tr>
                  {/each}
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <div class="empty">
            <div class="empty__icon"><Icon name="info" size={20} /></div>
            <div class="empty__title">Aset tidak disusutkan</div>
            <div class="empty__desc">Tanah dan aset tertentu tidak mengalami penyusutan sesuai kebijakan akuntansi.</div>
          </div>
        {/if}
      {:else if tab === 'mutasi'}
        {#if mutations.length === 0}
          <div class="empty">
            <div class="empty__icon"><Icon name="activity" size={20} /></div>
            <div class="empty__title">Belum ada mutasi</div>
            <div class="empty__desc">Riwayat mutasi aset akan tampil di sini.</div>
          </div>
        {:else}
          <div class="timeline">
            {#each mutations as mutation (mutation.id)}
              <div class="timeline__item">
                <span class="timeline__dot"></span>
                <div class="row row--between gap-8">
                  <span class="timeline__title">{mutation.keterangan}</span>
                  <span class="badge badge--outline badge--sm">{titleCase(mutation.jenis)}</span>
                </div>
                <div class="timeline__meta">{formatDateTime(mutation.tanggal)} · oleh {mutation.oleh}</div>
                {#if mutation.nilai}
                  <div class="timeline__desc">Nilai: {formatRupiah(mutation.nilai)}</div>
                {/if}
                {#if mutation.dari || mutation.ke}
                  <div class="timeline__desc">{mutation.dari ?? '-'} → {mutation.ke ?? '-'}</div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      {:else if tab === 'dokumen'}
        {#if fotoList.length}
          <div class="section-title">Foto Aset</div>
          <div class="detail-foto-grid mb-24">
            {#each fotoList as doc, index (doc.id)}
              <button
                type="button"
                class="detail-foto"
                title={`Lihat ${doc.nama}`}
                onclick={() => (previewFoto = doc)}
              >
                <img src={doc.url} alt={doc.nama} />
                {#if index === 0}<span class="detail-foto__badge">Foto utama</span>{/if}
              </button>
            {/each}
          </div>
        {/if}

        {#if dokumenLain.length}
          <div class="section-title">Dokumen Pendukung</div>
          <div>
            {#each dokumenLain as doc (doc.id)}
              <div class="file-row">
                <div class="file-row__icon"><Icon name="file" size={17} /></div>
                <div class="grow">
                  <div class="file-row__name">{doc.nama}</div>
                  <div class="file-row__meta">{JENIS_DOKUMEN_LABEL[doc.jenis] ?? doc.jenis} · {formatBytes(doc.ukuran)} · {formatDate(doc.diunggahPada)}</div>
                </div>
                {#if doc.url.startsWith('data:')}
                  <a class="btn btn--ghost btn--sm" href={doc.url} download={doc.nama}>
                    <Icon name="download" size={14} /> Unduh
                  </a>
                {:else}
                  <button class="btn btn--ghost btn--sm" onclick={() => unduhDokumen(doc.nama)}>
                    <Icon name="download" size={14} /> Unduh
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        {:else if !fotoList.length}
          <div class="empty">
            <div class="empty__icon"><Icon name="archive" size={20} /></div>
            <div class="empty__title">Belum ada dokumen</div>
            <div class="empty__desc">Unggah foto, BAST, faktur, atau sertifikat melalui menu ubah aset.</div>
          </div>
        {/if}
      {/if}
    </div>
  </div>
{/if}

<Modal
  open={Boolean(previewFoto)}
  title={previewFoto?.nama ?? 'Foto Aset'}
  subtitle={previewFoto ? `Diunggah ${formatDate(previewFoto.diunggahPada, 'long')}` : ''}
  wide={true}
  onclose={() => (previewFoto = null)}
>
  {#if previewFoto}
    <div class="foto-preview">
      <img src={previewFoto.url} alt={previewFoto.nama} />
    </div>
  {/if}
</Modal>

<Modal
  open={showDelete}
  title="Hapus aset ini?"
  subtitle="Aset akan dihapus dari daftar BMD dan tindakan tercatat pada jejak audit."
  onclose={() => (showDelete = false)}
>
  <div class="note note--danger">
    <Icon name="alert" />
    <div>
      <strong>{asset?.nama}</strong><br />
      <span class="mono text-sm">{asset?.kodeRegister}</span>
    </div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => (showDelete = false)} disabled={busy}>Batal</button>
    <button class="btn btn--danger" onclick={remove} disabled={busy}>
      <Icon name="trash" size={15} /> {busy ? 'Menghapus…' : 'Hapus aset'}
    </button>
  {/snippet}
</Modal>

{#if asset}
  <Modal
    open={showPrint}
    title={`Cetak KIB ${asset.kib} - Format Permendagri 47/2021`}
    subtitle="Format resmi Kartu Inventaris Barang sesuai Permendagri Nomor 47 Tahun 2021"
    wide={true}
    onclose={() => (showPrint = false)}
  >
    <div class="kib-preview-scroll">
      <div class="kib-preview-paper">
        <PermendagriKibReport {asset} {mutations} />
      </div>
    </div>

    {#snippet footer()}
      <div class="row row--between w-full" style="align-items:center;width:100%">
        <span class="text-xs text-muted">
          Pencetakan akan menghasilkan dokumen resmi KIB sesuai format Permendagri 47/2021.
        </span>
        <div class="row gap-8">
          <button type="button" class="btn" onclick={() => (showPrint = false)}>Tutup</button>
          <button
            type="button"
            class="btn btn--primary"
            onclick={() => {
              window.print()
            }}
          >
            <Icon name="printer" size={15} /> Cetak Dokumen Resmi
          </button>
        </div>
      </div>
    {/snippet}
  </Modal>

  <!-- Dokumen cetak yang dieksekusi saat print / Simpan PDF -->
  <div class="kib-print-only-container" aria-hidden="true">
    <PermendagriKibReport {asset} {mutations} />
  </div>
{/if}

<style>
  .tambah { color: var(--success); font-weight: 650; white-space: nowrap; }
  .kejadian td { background: var(--brand-soft); white-space: normal; }
  .kejadian div { display: flex; flex-direction: column; gap: 2px; position: sticky; left: 12px; max-width: calc(100vw - 90px); width: max-content; font-size: 12.5px; }
  .kib-preview-scroll {
    max-height: 72vh;
    overflow-y: auto;
    background: var(--surface-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: 16px;
  }

  .kib-preview-paper {
    background: #ffffff;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
    border-radius: 2px;
  }

  .kib-print-only-container {
    display: none;
  }

  .detail-hero__thumb--foto {
    padding: 0;
    overflow: hidden;
    background: var(--surface-3);
  }
  .detail-hero__thumb--foto :global(img) {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .detail-foto-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }
  .detail-foto {
    position: relative;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--surface-2);
    cursor: zoom-in;
  }
  .detail-foto img {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    transition: transform 0.18s ease;
  }
  .detail-foto:hover img {
    transform: scale(1.04);
  }
  .detail-foto__badge {
    position: absolute;
    top: 8px;
    left: 8px;
    background: rgba(15, 23, 42, 0.72);
    color: #fff;
    font-size: 10.5px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
  }
  .foto-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-3);
    border-radius: var(--radius-sm);
    padding: 8px;
    max-height: 70vh;
  }
  .foto-preview img {
    max-width: 100%;
    max-height: calc(70vh - 16px);
    object-fit: contain;
    border-radius: var(--radius-sm);
  }
  @media (max-width: 900px) {
    .detail-foto-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @media (max-width: 640px) {
    .detail-foto-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media print {
    .kib-print-only-container {
      display: block !important;
      position: absolute;
      top: 0;
      left: 0;
      width: 100% !important;
      background: #ffffff !important;
      color: #000000 !important;
      z-index: 999999;
    }
  }
</style>

<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { KibCode, KomptabilitasConfig, KomptabilitasMode } from '$lib/types'
  import { KIB_REF, KOMPTABILITAS_MODE_LABEL, KOMPTABILITAS_LABEL } from '$lib/types'
  import { formatRupiah } from '$lib/utils/format'
  import { canAddMasterData } from '$lib/master-data-permissions'
  import { KIB_PEMELIHARAAN, galatMatriks } from '$lib/pemeliharaan'
  import { DEFAULT_KOMPTABILITAS_CONFIG, cloneKomptabilitasConfig, klasifikasiKomptabilitas } from '$lib/utils/komptabilitas'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import CurrencyInput from '$lib/components/CurrencyInput.svelte'
  import MatriksPemeliharaan from '$lib/components/MatriksPemeliharaan.svelte'

  const canManage = $derived(canAddMasterData(auth.user?.role))
  const kibList = Object.keys(KIB_REF) as KibCode[]
  const TAB = [
    { id: 'klasifikasi', label: 'Klasifikasi aset' },
    { id: 'pemeliharaan', label: 'Matriks pemeliharaan' },
  ] as const

  let tab = $state<(typeof TAB)[number]['id']>('klasifikasi')
  let config = $state<KomptabilitasConfig>(cloneKomptabilitasConfig(DEFAULT_KOMPTABILITAS_CONFIG))
  /** Salinan yang terakhir tersimpan, untuk tahu apakah ada perubahan. */
  let tersimpan = $state('')
  let loading = $state(true)
  let saving = $state(false)
  let loadError = $state('')

  const isi = () =>
    JSON.stringify({ ambangNilai: config.ambangNilai, aturan: config.aturan, matriks: config.pemeliharaanMatriks })
  const berubah = $derived(!!tersimpan && isi() !== tersimpan)
  const matriksValid = $derived(KIB_PEMELIHARAAN.every((kib) => !galatMatriks(config.pemeliharaanMatriks[kib])))

  const terima = (hasil: KomptabilitasConfig) => {
    config = cloneKomptabilitasConfig(hasil)
    tersimpan = isi()
  }

  const pesan = (err: unknown, bawaan: string) => (err as { messageForUser?: string }).messageForUser ?? bawaan

  const load = async () => {
    loading = true
    loadError = ''
    try {
      terima(await api.master.komptabilitas())
    } catch (err) {
      loadError = pesan(err, 'Gagal memuat konfigurasi komptabilitas.')
    } finally {
      loading = false
    }
  }

  onMount(load)

  const hasil = (kib: KibCode) => klasifikasiKomptabilitas(kib, config.ambangNilai, config)

  const save = async () => {
    if (!canManage || saving) return
    if (!Number.isFinite(config.ambangNilai) || config.ambangNilai < 0) {
      toast.error('Ambang nilai harus berupa angka nol atau lebih.')
      return
    }
    if (!matriksValid) {
      tab = 'pemeliharaan'
      toast.error('Ada golongan dengan matriks pemeliharaan yang belum valid.')
      return
    }
    saving = true
    try {
      terima(
        await api.master.saveKomptabilitas({
          ambangNilai: config.ambangNilai,
          aturan: { ...config.aturan },
          pemeliharaanMatriks: $state.snapshot(config.pemeliharaanMatriks),
        }),
      )
      toast.success('Konfigurasi komptabilitas tersimpan.')
    } catch (err) {
      toast.error(pesan(err, 'Gagal menyimpan konfigurasi.'))
    } finally {
      saving = false
    }
  }

  const reset = () => {
    config = cloneKomptabilitasConfig(DEFAULT_KOMPTABILITAS_CONFIG)
    toast.info('Formulir dikembalikan ke nilai bawaan. Simpan untuk menerapkan.')
  }
</script>

<PageHeader
  title="Komptabilitas"
  subtitle="Klasifikasi intra dan ekstrakomptabel, serta tambahan masa manfaat dari pemeliharaan"
  icon="sliders"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Referensi' }, { label: 'Komptabilitas' }]}
>
  <button class="btn btn--sm" onclick={load} disabled={loading || saving}>
    <Icon name="refresh" size={15} /> Muat ulang
  </button>
</PageHeader>

{#if loadError}
  <div class="note note--danger mb-16" role="alert">
    <Icon name="alert" />
    <div class="grow">{loadError}</div>
    <button class="btn btn--sm" onclick={load}>Coba lagi</button>
  </div>
{:else if loading}
  <div class="card card__body" role="status" aria-label="Memuat konfigurasi">
    <div class="skeleton" style="height:18px;width:30%"></div>
    <div class="skeleton mt-16" style="height:38px"></div>
    <div class="skeleton mt-16" style="height:120px"></div>
  </div>
{:else}
  {#if !canManage}
    <div class="note mb-16"><Icon name="lock" /><div class="grow">Anda hanya dapat melihat. Perubahan memerlukan peran Admin BMD.</div></div>
  {/if}

  <div class="card">
    <div class="tabs bilah" role="group" aria-label="Bagian komptabilitas">
      {#each TAB as t (t.id)}
        <button type="button" class="tab" class:is-active={tab === t.id} aria-pressed={tab === t.id} onclick={() => (tab = t.id)}>
          {t.label}
        </button>
      {/each}
    </div>

    <div class="card__body">
      {#if tab === 'klasifikasi'}
        <p class="pengantar">
          Aset <strong>intrakomptabel</strong> dicatat pada neraca. Aset <strong>ekstrakomptabel</strong> hanya dicatat pada
          Kartu Inventaris Barang. Aturan ini dipakai untuk mengusulkan klasifikasi aset baru, dan masih bisa diubah di formulir aset.
        </p>

        <div class="field ambang">
          <label class="field__label" for="ambang">Ambang nilai perolehan</label>
          <CurrencyInput id="ambang" bind:value={config.ambangNilai} disabled={!canManage} />
          <span class="field__hint">Pada aturan otomatis, nilai minimal {formatRupiah(config.ambangNilai)} diusulkan intrakomptabel.</span>
        </div>

        <h2 class="section-title mt-24">Aturan per golongan KIB</h2>
        <div class="table-wrap">
          <table class="table aturan">
            <thead>
              <tr>
                <th scope="col">Golongan</th>
                <th scope="col">Aturan</th>
                <th scope="col">Pada nilai sebesar ambang</th>
              </tr>
            </thead>
            <tbody>
              {#each kibList as kib (kib)}
                <tr>
                  <td>
                    <div class="golongan">
                      <span class="kib-chip">{kib}</span>
                      <span>
                        <span class="golongan__nama">{KIB_REF[kib].nama}</span>
                        <span class="golongan__kode mono">{KIB_REF[kib].kode}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <select
                      class="select"
                      aria-label={`Aturan komptabilitas KIB ${kib}`}
                      value={config.aturan[kib]}
                      disabled={!canManage}
                      onchange={(e) => (config.aturan[kib] = e.currentTarget.value as KomptabilitasMode)}
                    >
                      {#each Object.entries(KOMPTABILITAS_MODE_LABEL) as [value, label] (value)}
                        <option {value}>{label}</option>
                      {/each}
                    </select>
                  </td>
                  <td>
                    <span class="badge" class:badge--brand={hasil(kib) === 'INTRAKOMPTABEL'} class:badge--outline={hasil(kib) === 'EKSTRAKOMPTABEL'}>
                      {KOMPTABILITAS_LABEL[hasil(kib)]}
                    </span>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="pengantar">
          Saat pemeliharaan selesai, biayanya menambah nilai aset dan dapat menambah masa manfaatnya sesuai tabel di bawah.
          Angka bawaan hanya contoh, isi sesuai kebijakan akuntansi daerah.
        </p>
        <MatriksPemeliharaan bind:matriks={config.pemeliharaanMatriks} disabled={!canManage} />
      {/if}
    </div>

    <div class="simpan">
      <p class="simpan__status" role="status">
        {#if berubah}
          <strong>Ada perubahan yang belum disimpan.</strong>
        {:else if config.diperbaruiPada}
          Disimpan {new Date(config.diperbaruiPada).toLocaleString('id-ID')} oleh {config.diperbaruiOleh}.
        {:else}
          Belum pernah diubah dari nilai bawaan.
        {/if}
      </p>
      {#if canManage}
        <div class="row row--wrap gap-8">
          <button class="btn" type="button" onclick={reset} disabled={saving}>Kembalikan bawaan</button>
          <button class="btn btn--primary" type="button" onclick={save} disabled={saving || !berubah}>
            <Icon name="check" size={15} /> {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bilah { padding: 0 16px; }
  .bilah .tab { min-height: 48px; }
  .pengantar { margin: 0 0 18px; max-width: 68ch; color: var(--muted); font-size: 13px; line-height: 1.6; }
  .ambang { max-width: 340px; }
  .aturan td { vertical-align: middle; }
  .aturan .select { min-width: 190px; max-width: 240px; min-height: 40px; }
  .golongan { display: flex; align-items: center; gap: 10px; }
  .golongan__nama { display: block; font-weight: 600; font-size: 13px; }
  .golongan__kode { display: block; font-size: 11px; color: var(--muted); }
  .kib-chip {
    display: inline-grid; place-items: center; width: 28px; height: 28px; flex: none;
    border-radius: 6px; background: var(--brand-soft); color: var(--brand); font-size: 12px; font-weight: 700;
  }
  .simpan {
    position: sticky; bottom: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px 18px; border-top: 1px solid var(--border); background: var(--surface);
    border-radius: 0 0 var(--radius) var(--radius);
  }
  .simpan__status { margin: 0; font-size: 12.5px; color: var(--muted); }
  .simpan__status strong { color: var(--text); }
</style>

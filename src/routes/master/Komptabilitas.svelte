<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { KibCode, KomptabilitasConfig, KomptabilitasMode } from '$lib/types'
  import {
    KIB_REF,
    KOMPTABILITAS_MODE_LABEL,
    KOMPTABILITAS_LABEL,
  } from '$lib/types'
  import { formatRupiah } from '$lib/utils/format'
  import { canAddMasterData } from '$lib/master-data-permissions'
  import { DEFAULT_KOMPTABILITAS_CONFIG, klasifikasiKomptabilitas } from '$lib/utils/komptabilitas'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import CurrencyInput from '$lib/components/CurrencyInput.svelte'

  const canManage = $derived(canAddMasterData(auth.user?.role))

  let config = $state<KomptabilitasConfig>({
    ...DEFAULT_KOMPTABILITAS_CONFIG,
    aturan: { ...DEFAULT_KOMPTABILITAS_CONFIG.aturan },
  })
  let loading = $state(true)
  let saving = $state(false)
  let loadError = $state('')

  const kibList = Object.keys(KIB_REF) as KibCode[]

  const load = async () => {
    loading = true
    loadError = ''
    try {
      const result = await api.master.komptabilitas()
      config = { ...result, aturan: { ...result.aturan } }
    } catch (err) {
      loadError = (err as { messageForUser?: string }).messageForUser ?? 'Gagal memuat konfigurasi komptabilitas.'
    } finally {
      loading = false
    }
  }

  onMount(load)

  const contohNilai = $derived(
    config.ambangNilai > 0 ? config.ambangNilai : 1_000_000,
  )

  const setAturan = (kib: KibCode, mode: string) => {
    config.aturan[kib] = mode as KomptabilitasMode
  }

  const save = async () => {
    if (!canManage || saving) return
    if (!Number.isFinite(config.ambangNilai) || config.ambangNilai < 0) {
      toast.error('Ambang nilai harus berupa angka nol atau lebih.')
      return
    }
    saving = true
    try {
      const result = await api.master.saveKomptabilitas({
        ambangNilai: config.ambangNilai,
        aturan: { ...config.aturan },
      })
      config = { ...result, aturan: { ...result.aturan } }
      toast.success('Konfigurasi komptabilitas berhasil disimpan.')
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan konfigurasi.')
    } finally {
      saving = false
    }
  }

  const reset = () => {
    config = {
      ...DEFAULT_KOMPTABILITAS_CONFIG,
      aturan: { ...DEFAULT_KOMPTABILITAS_CONFIG.aturan },
    }
    toast.info('Formulir dikembalikan ke nilai bawaan. Simpan untuk menerapkan.')
  }
</script>

<PageHeader
  title="Komptabilitas"
  subtitle="Atur ambang nilai dan aturan pencatatan aset intrakomptabel atau ekstrakomptabel"
  icon="sliders"
  breadcrumbs={[
    { label: 'Beranda', href: '#/' },
    { label: 'Referensi' },
    { label: 'Komptabilitas' },
  ]}
>
  <button class="btn btn--ghost btn--sm" onclick={load} disabled={loading || saving}>
    <Icon name="refresh" size={15} /> Muat ulang
  </button>
</PageHeader>

{#if loadError}
  <div class="note note--danger mb-16">
    <Icon name="alert" />
    <div class="grow">{loadError}</div>
    <button class="btn btn--sm" onclick={load}>Coba lagi</button>
  </div>
{/if}

<div class="note mb-16">
  <Icon name="info" />
  <div class="grow">
    Aset <strong>intrakomptabel</strong> dicatat pada neraca, sedangkan <strong>ekstrakomptabel</strong> hanya
    dicatat pada Kartu Inventaris Barang. Nilai aset yang mencapai ambang akan otomatis diusulkan sebagai
    intrakomptabel saat dibuat, dan operator masih dapat mengubahnya di formulir aset.
  </div>
</div>

{#if loading}
  <div class="card card__body">
    <div class="skeleton" style="height:18px;width:30%"></div>
    <div class="skeleton mt-16" style="height:38px"></div>
    <div class="skeleton mt-16" style="height:120px"></div>
  </div>
{:else}
  <div class="card mb-16">
    <div class="card__head">
      <div>
        <div class="card__title">Ambang Nilai</div>
        <div class="card__sub">Batas nilai perolehan untuk klasifikasi otomatis</div>
      </div>
      <Icon name="scale" size={18} />
    </div>
    <div class="card__body">
      <div class="form-grid">
        <div class="field">
          <label class="field__label" for="ambang">Ambang nilai perolehan</label>
          <CurrencyInput
            id="ambang"
            bind:value={config.ambangNilai}
            disabled={!canManage}
            placeholder="0"
          />
          <span class="field__hint">
            Aset dengan nilai perolehan minimal {formatRupiah(config.ambangNilai)} diusulkan intrakomptabel.
          </span>
        </div>

        <p class="field span-2 text-sm">
          Perhitungan pemeliharaan diatur sebagai matriks per golongan KIB di <a href="#/pengaturan">Pengaturan</a>.
        </p>

        <div class="field">
          <label class="field__label" for="diperbarui">Terakhir diperbarui</label>
          <input
            id="diperbarui"
            class="input"
            readonly
            value={config.diperbaruiPada
              ? `${new Date(config.diperbaruiPada).toLocaleString('id-ID')} oleh ${config.diperbaruiOleh}`
              : 'Belum pernah disimpan'}
          />
          <span class="field__hint">Perubahan akan tercatat pada riwayat konfigurasi.</span>
        </div>
      </div>
    </div>
  </div>

  <div class="card mb-16">
    <div class="card__head">
      <div>
        <div class="card__title">Aturan per Golongan KIB</div>
        <div class="card__sub">Tentukan cara klasifikasi untuk masing-masing jenis aset</div>
      </div>
      <Icon name="layers" size={18} />
    </div>
    <div class="card__body">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Golongan</th>
              <th>Kode</th>
              <th>Aturan</th>
              <th>Contoh hasil</th>
            </tr>
          </thead>
          <tbody>
            {#each kibList as kib (kib)}
              <tr>
                <td>
                  <div class="row gap-8" style="align-items:center">
                    <span class="kib-chip">{kib}</span>
                    <span class="cell-strong">{KIB_REF[kib].nama}</span>
                  </div>
                </td>
                <td class="mono text-sm">{KIB_REF[kib].kode}</td>
                <td>
                  <select
                    class="select select--sm"
                    aria-label={`Aturan komptabilitas KIB ${kib}`}
                    value={config.aturan[kib]}
                    disabled={!canManage}
                    onchange={(e) => setAturan(kib, e.currentTarget.value)}
                  >
                    {#each Object.entries(KOMPTABILITAS_MODE_LABEL) as [value, label] (value)}
                      <option {value}>{label}</option>
                    {/each}
                  </select>
                </td>
                <td>
                  <span
                    class="badge"
                    class:badge--brand={klasifikasiKomptabilitas(kib, contohNilai, config) === 'INTRAKOMPTABEL'}
                    class:badge--outline={klasifikasiKomptabilitas(kib, contohNilai, config) === 'EKSTRAKOMPTABEL'}
                  >
                    {KOMPTABILITAS_LABEL[klasifikasiKomptabilitas(kib, contohNilai, config)]}
                  </span>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  {#if canManage}
    <div class="card">
      <div class="card__foot row row--between" style="border-top:0;background:transparent;padding:0">
        <div class="text-sm text-muted">
          <Icon name="info" size={14} /> Pengaturan berlaku untuk aset baru setelah disimpan.
        </div>
        <div class="row row--wrap gap-8">
          <button class="btn" type="button" onclick={reset} disabled={saving}>Kembalikan bawaan</button>
          <button class="btn btn--primary" type="button" onclick={save} disabled={saving}>
            <Icon name="check" size={15} /> {saving ? 'Menyimpan…' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>
    </div>
  {:else}
    <div class="note">
      <Icon name="lock" />
      <div class="grow">Anda hanya dapat melihat konfigurasi ini. Perubahan memerlukan peran Admin BMD.</div>
    </div>
  {/if}
{/if}

<style>
  .kib-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    background: var(--brand-soft);
    color: var(--brand);
    font-size: 11.5px;
    font-weight: 700;
    flex: none;
  }
  .select--sm {
    height: 32px;
    padding: 0 30px 0 10px;
    font-size: 12.5px;
    max-width: 220px;
  }
  .cell-strong {
    font-weight: 600;
    font-size: 12.5px;
  }
</style>

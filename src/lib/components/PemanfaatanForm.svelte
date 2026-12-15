<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { terikatSkpd } from '$lib/opname'
  import { galatPemanfaatan, halanganPemanfaatan } from '$lib/pengajuan'
  import type { Asset, Utilization, UtilizationCreate } from '$lib/types'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  import CurrencyInput from './CurrencyInput.svelte'
  import PilihAset from './PilihAset.svelte'

  let { onclose, onsaved }: { onclose: () => void; onsaved: () => void } = $props()

  /** `lazim` hanya petunjuk; batas resminya punya pengecualian sehingga tidak dipaksakan. */
  const BENTUK: { value: Utilization['bentuk']; label: string; ket: string; lazim: number }[] = [
    { value: 'SEWA', label: 'Sewa', ket: 'Dipakai pihak lain dengan uang sewa', lazim: 5 },
    { value: 'PINJAM_PAKAI', label: 'Pinjam Pakai', ket: 'Antarpemerintah, tanpa imbalan', lazim: 5 },
    { value: 'KSP', label: 'KSP', ket: 'Kerja sama untuk menambah pendapatan', lazim: 30 },
    { value: 'BOT', label: 'BGS/BSG', ket: 'Mitra membangun lalu menyerahkan', lazim: 30 },
    { value: 'KSPI', label: 'KSPI', ket: 'Penyediaan infrastruktur', lazim: 50 },
  ]

  const terikat = terikatSkpd(auth.user?.role)

  let skpdId = $state('')
  let aset = $state<Asset | null>(null)
  let isi = $state<UtilizationCreate>({
    asetId: '', bentuk: 'SEWA', mitra: '', nilai: 0, kontribusiTahunan: 0, periodeMulai: '', periodeSelesai: '',
  })
  let galat = $state<Partial<Record<keyof UtilizationCreate, string>>>({})
  let galatSimpan = $state('')
  let menyimpan = $state(false)
  let siap = $state(!terikat)

  const bentuk = $derived(BENTUK.find((b) => b.value === isi.bentuk)!)
  const bagiHasil = $derived(isi.bentuk === 'KSP' || isi.bentuk === 'BOT' || isi.bentuk === 'KSPI')
  const lamaTahun = $derived(
    isi.periodeMulai && isi.periodeSelesai > isi.periodeMulai
      ? (Date.parse(isi.periodeSelesai) - Date.parse(isi.periodeMulai)) / (365.25 * 86_400_000)
      : 0,
  )

  onMount(async () => {
    if (!terikat) return
    try {
      skpdId = (await api.master.skpd()).find((s) => s.nama === auth.user?.skpdNama)?.id ?? ''
      siap = !!skpdId
      if (!skpdId) galatSimpan = 'Akun Anda belum terhubung ke SKPD.'
    } catch {
      galatSimpan = 'Data SKPD gagal dimuat.'
    }
  })

  const tutup = () => {
    if (!menyimpan) onclose()
  }

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (menyimpan) return
    galatSimpan = ''
    const data: UtilizationCreate = {
      ...$state.snapshot(isi),
      asetId: aset?.id ?? '',
      nilai: isi.bentuk === 'PINJAM_PAKAI' ? 0 : isi.nilai,
      kontribusiTahunan: bagiHasil ? isi.kontribusiTahunan : undefined,
    }
    galat = galatPemanfaatan(data)
    if (Object.keys(galat).length) {
      await tick()
      document.querySelector<HTMLElement>('#pmf-form [aria-invalid="true"], #pmf-form .input--invalid')?.focus()
      return
    }
    menyimpan = true
    try {
      const hasil = await api.utilization.create(data)
      toast.success(`Perjanjian ${hasil.nomor} tersimpan sebagai draft.`)
      onsaved()
    } catch (err) {
      galatSimpan = (err as { messageForUser?: string }).messageForUser ?? 'Perjanjian gagal disimpan.'
    } finally {
      menyimpan = false
    }
  }
</script>

<Modal open title="Tambah Pemanfaatan" subtitle="Pilih barangnya, lalu isi perjanjian. Tersimpan sebagai draft." wide onclose={tutup}>
  <form id="pmf-form" class="form-bagian" onsubmit={simpan} novalidate>
    <section aria-labelledby="pmf-h-aset">
      <h3 id="pmf-h-aset">Barang <span class="req">*</span></h3>
      {#if siap}
        <PilihAset id="pmf-aset" bind:aset {skpdId} halangan={(a) => halanganPemanfaatan(a)} error={galat.asetId} onpilih={() => (galat.asetId = undefined)} />
      {/if}
    </section>

    <section aria-labelledby="pmf-h-janji">
      <h3 id="pmf-h-janji">Perjanjian</h3>
      <div class="form-grid">
        <fieldset class="pilihan-kartu span-2">
          <legend class="field__label">Bentuk pemanfaatan</legend>
          <div>
            {#each BENTUK as b (b.value)}
              <label class:aktif={isi.bentuk === b.value}>
                <input type="radio" name="bentuk" value={b.value} bind:group={isi.bentuk} />
                <span><strong>{b.label}</strong><small>{b.ket}</small></span>
              </label>
            {/each}
          </div>
        </fieldset>
        <div class="field span-2">
          <label class="field__label" for="pmf-mitra">Mitra <span class="req">*</span></label>
          <input id="pmf-mitra" class="input" maxlength="160" bind:value={isi.mitra} aria-invalid={!!galat.mitra} />
          {#if galat.mitra}<span class="field__error">{galat.mitra}</span>{/if}
        </div>
        {#if isi.bentuk !== 'PINJAM_PAKAI'}
          <div class="field">
            <label class="field__label" for="pmf-nilai">Nilai perjanjian {#if isi.bentuk === 'SEWA'}<span class="req">*</span>{/if}</label>
            <CurrencyInput id="pmf-nilai" bind:value={isi.nilai} invalid={!!galat.nilai} />
            {#if galat.nilai}<span class="field__error">{galat.nilai}</span>{/if}
          </div>
        {/if}
        {#if bagiHasil}
          <div class="field">
            <label class="field__label" for="pmf-kontribusi">Kontribusi tetap per tahun</label>
            <CurrencyInput id="pmf-kontribusi" bind:value={isi.kontribusiTahunan} />
          </div>
        {/if}
        <div class="field">
          <label class="field__label" for="pmf-mulai">Berlaku mulai <span class="req">*</span></label>
          <input id="pmf-mulai" class="input" type="date" bind:value={isi.periodeMulai} aria-invalid={!!galat.periodeMulai} />
          {#if galat.periodeMulai}<span class="field__error">{galat.periodeMulai}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="pmf-selesai">Berakhir <span class="req">*</span></label>
          <input id="pmf-selesai" class="input" type="date" min={isi.periodeMulai} bind:value={isi.periodeSelesai} aria-invalid={!!galat.periodeSelesai} />
          {#if galat.periodeSelesai}<span class="field__error">{galat.periodeSelesai}</span>{/if}
        </div>
        {#if lamaTahun > bentuk.lazim + 0.02}
          <p class="note note--warning span-2" role="status">
            <Icon name="alert" /><span>{bentuk.label} umumnya paling lama {bentuk.lazim} tahun. Pastikan ada dasar untuk jangka waktu ini.</span>
          </p>
        {/if}
      </div>
    </section>

    {#if galatSimpan}<div class="note note--danger" role="alert"><Icon name="alert" /><span>{galatSimpan}</span></div>{/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={tutup} disabled={menyimpan}>Batal</button>
    <button class="btn btn--primary" type="submit" form="pmf-form" disabled={menyimpan || !siap}>
      <Icon name="check" size={15} /> {menyimpan ? 'Menyimpan…' : 'Simpan draft'}
    </button>
  {/snippet}
</Modal>

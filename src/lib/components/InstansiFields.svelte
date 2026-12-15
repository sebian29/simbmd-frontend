<script lang="ts">
  import { TINGKAT_LABEL, UKURAN_LOGO_MAKS, type InstansiProfil } from '$lib/setup'

  let { profil = $bindable(), id = 'instansi' }: { profil: InstansiProfil; id?: string } = $props()

  let galatLogo = $state('')
  let berkas = $state<HTMLInputElement>()

  const pilihLogo = (event: Event & { currentTarget: HTMLInputElement }) => {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    galatLogo = ''
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) galatLogo = 'Berkas harus PNG, JPG, atau WEBP.'
    else if (file.size > UKURAN_LOGO_MAKS) galatLogo = 'Ukuran logo maksimal 2 MB.'
    if (galatLogo) return
    const reader = new FileReader()
    reader.onload = () => (profil.logo = String(reader.result))
    reader.onerror = () => (galatLogo = 'Berkas tidak dapat dibaca.')
    reader.readAsDataURL(file)
  }

  const hapusLogo = () => {
    profil.logo = null
    if (berkas) berkas.value = ''
  }
</script>

<div class="form-grid">
  <div class="field">
    <label class="field__label" for="{id}-tingkat">Tingkat pemerintahan <span class="req">*</span></label>
    <select id="{id}-tingkat" class="select" bind:value={profil.tingkat}>
      {#each Object.entries(TINGKAT_LABEL) as [value, label] (value)}
        <option {value}>{label}</option>
      {/each}
    </select>
  </div>
  <div class="field">
    <label class="field__label" for="{id}-nama">Nama daerah <span class="req">*</span></label>
    <input id="{id}-nama" class="input" bind:value={profil.namaDaerah} />
    <span class="field__hint">Tanpa kata {TINGKAT_LABEL[profil.tingkat]}.</span>
  </div>
  <div class="field">
    <label class="field__label" for="{id}-provinsi">Provinsi <span class="req">*</span></label>
    <input id="{id}-provinsi" class="input" bind:value={profil.provinsi} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-kode-prov">Kode provinsi <span class="req">*</span></label>
    <input id="{id}-kode-prov" class="input mono" inputmode="numeric" maxlength="2" bind:value={profil.kodeProvinsi} />
    <span class="field__hint">2 digit kode wilayah. Dipakai pada kode register barang.</span>
  </div>
  {#if profil.tingkat !== 'PROVINSI'}
    <div class="field">
      <label class="field__label" for="{id}-kode-kab">Kode {TINGKAT_LABEL[profil.tingkat].toLowerCase()} <span class="req">*</span></label>
      <input id="{id}-kode-kab" class="input mono" inputmode="numeric" maxlength="2" bind:value={profil.kodeKabKota} />
      <span class="field__hint">2 digit kode wilayah.</span>
    </div>
  {/if}
  <div class="field">
    <label class="field__label" for="{id}-ibukota">Ibu kota <span class="req">*</span></label>
    <input id="{id}-ibukota" class="input" bind:value={profil.ibuKota} />
    <span class="field__hint">Dipakai sebagai tempat pada tanda tangan laporan.</span>
  </div>
  <div class="field span-2">
    <label class="field__label" for="{id}-alamat">Alamat kantor <span class="req">*</span></label>
    <input id="{id}-alamat" class="input" bind:value={profil.alamat} />
    <span class="field__hint">Jalan, nomor, dan kecamatan.</span>
  </div>
  <div class="field">
    <label class="field__label" for="{id}-pos">Kode pos</label>
    <input id="{id}-pos" class="input" inputmode="numeric" bind:value={profil.kodePos} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-telepon">Telepon <span class="req">*</span></label>
    <input id="{id}-telepon" class="input" type="tel" bind:value={profil.telepon} />
  </div>
  <div class="field span-2">
    <label class="field__label" for="{id}-email">Email instansi <span class="req">*</span></label>
    <input id="{id}-email" class="input" type="email" bind:value={profil.email} />
  </div>
  <div class="field span-2">
    <label class="field__label" for="{id}-logo">Logo daerah</label>
    <input id="{id}-logo" bind:this={berkas} class="input" type="file" accept="image/png,image/jpeg,image/webp" onchange={pilihLogo} />
    <span class="field__hint">PNG, JPG, atau WEBP, maksimal 2 MB. Tanpa logo, laporan memakai lambang bawaan.</span>
    {#if galatLogo}<span class="field__hint" role="alert" style="color:var(--danger)">{galatLogo}</span>{/if}
    {#if profil.logo}
      <button type="button" class="btn btn--sm" style="align-self:flex-start;min-height:44px" onclick={hapusLogo}>Hapus logo</button>
    {/if}
  </div>
</div>

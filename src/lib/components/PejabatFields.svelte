<script lang="ts">
  import type { PejabatDaerah } from '$lib/setup'

  let { pejabat = $bindable(), id = 'pejabat' }: { pejabat: PejabatDaerah; id?: string } = $props()
</script>

<div class="form-grid">
  <div class="field span-2">
    <label class="field__label" for="{id}-kdh">Nama kepala daerah <span class="req">*</span></label>
    <input id="{id}-kdh" class="input" bind:value={pejabat.kepalaDaerahNama} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-kelola">Pengelola Barang (Sekretaris Daerah) <span class="req">*</span></label>
    <input id="{id}-kelola" class="input" bind:value={pejabat.pengelolaNama} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-kelola-nip">NIP Pengelola Barang <span class="req">*</span></label>
    <input id="{id}-kelola-nip" class="input" inputmode="numeric" bind:value={pejabat.pengelolaNip} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-usaha">Pejabat Penatausahaan Barang <span class="req">*</span></label>
    <input id="{id}-usaha" class="input" bind:value={pejabat.penatausahaanNama} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-usaha-nip">NIP Pejabat Penatausahaan <span class="req">*</span></label>
    <input id="{id}-usaha-nip" class="input" inputmode="numeric" bind:value={pejabat.penatausahaanNip} />
  </div>
</div>

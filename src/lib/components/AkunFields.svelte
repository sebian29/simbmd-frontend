<script lang="ts">
  import { PANJANG_PASSWORD_MIN, type AkunAwal } from '$lib/setup'

  let { akun = $bindable(), id }: { akun: AkunAwal; id: string } = $props()
  let lihat = $state(false)
</script>

<div class="form-grid">
  <div class="field">
    <label class="field__label" for="{id}-nama">Nama lengkap <span class="req">*</span></label>
    <input id="{id}-nama" class="input" autocomplete="off" bind:value={akun.nama} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-nip">NIP <span class="req">*</span></label>
    <input id="{id}-nip" class="input" inputmode="numeric" autocomplete="off" bind:value={akun.nip} />
    <span class="field__hint">18 digit.</span>
  </div>
  <div class="field">
    <label class="field__label" for="{id}-email">Email <span class="req">*</span></label>
    <input id="{id}-email" class="input" type="email" autocomplete="off" bind:value={akun.email} />
  </div>
  <div class="field">
    <label class="field__label" for="{id}-user">Username <span class="req">*</span></label>
    <input id="{id}-user" class="input" autocomplete="off" autocapitalize="none" bind:value={akun.username} />
  </div>
  <div class="field span-2">
    <label class="field__label" for="{id}-sandi">Password <span class="req">*</span></label>
    <input id="{id}-sandi" class="input" type={lihat ? 'text' : 'password'} autocomplete="new-password" bind:value={akun.password} />
    <span class="field__hint">Minimal {PANJANG_PASSWORD_MIN} karakter, memuat huruf dan angka.</span>
    <button type="button" class="btn btn--sm" style="align-self:flex-start;min-height:44px" aria-pressed={lihat} onclick={() => (lihat = !lihat)}>
      {lihat ? 'Sembunyikan password' : 'Tampilkan password'}
    </button>
  </div>
</div>

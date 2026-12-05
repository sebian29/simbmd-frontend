<script lang="ts">
  import { api } from '$lib/api'
  import { toast } from '$lib/stores/toast.svelte'
  import Modal from './Modal.svelte'

  /** sandi terisi berarti password sudah dibuat dan tinggal disampaikan. */
  let { id, nama, sandi = '', onclose }: { id: string; nama: string; sandi?: string; onclose: () => void } = $props()

  let hasil = $state('')
  let galat = $state('')
  let memproses = $state(false)
  const tampil = $derived(hasil || sandi)

  const reset = async () => {
    memproses = true
    galat = ''
    try {
      hasil = (await api.users.resetPassword(id)).passwordSementara
    } catch (err) {
      const e = err as { detail?: string; messageForUser?: string }
      galat = e.detail || e.messageForUser || 'Password gagal direset.'
    } finally {
      memproses = false
    }
  }

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(tampil)
      toast.success('Password sementara disalin.')
    } catch {
      toast.error('Gagal menyalin. Salin secara manual.')
    }
  }
</script>

<Modal open title={tampil ? 'Password sementara' : 'Reset password'} subtitle={nama} onclose={() => !memproses && onclose()}>
  {#if tampil}
    <p class="mb-16">Sampaikan langsung kepada pemilik akun. Password ini hanya ditampilkan sekali dan wajib diganti saat masuk.</p>
    <p class="sandi mono" data-testid="password-sementara">{tampil}</p>
  {:else}
    <p>Password lama akan tidak berlaku. {nama} menerima password sementara dan wajib menggantinya saat masuk.</p>
  {/if}
  {#if galat}<div class="note note--danger mt-8" role="alert">{galat}</div>{/if}
  {#snippet footer()}
    {#if tampil}
      <button class="btn" onclick={salin}>Salin password</button>
      <button class="btn btn--primary" onclick={onclose}>Selesai</button>
    {:else}
      <button class="btn" onclick={onclose} disabled={memproses}>Batal</button>
      <button class="btn btn--primary" onclick={reset} disabled={memproses}>{memproses ? 'Memproses…' : 'Reset password'}</button>
    {/if}
  {/snippet}
</Modal>

<style>
  .sandi { font-size: 20px; margin: 0; user-select: all; overflow-wrap: anywhere; }
</style>

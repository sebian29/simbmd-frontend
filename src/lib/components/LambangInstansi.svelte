<script lang="ts">
  let { logo = null, size = 54 }: { logo?: string | null; size?: number } = $props()
</script>

{#if logo}
  <img src={logo} alt="Logo instansi" width={size} height={size} style="object-fit:contain;display:block" />
{:else}
  <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true">
    <path d="M32 4 L48 14 L48 34 C48 46 32 58 32 58 C32 58 16 46 16 34 L16 14 Z" stroke="#000" stroke-width="2" fill="#fff" />
    <path d="M32 10 L44 18 L44 32 C44 42 32 50 32 50 C32 50 20 42 20 32 L20 18 Z" fill="#f0f0f0" stroke="#000" stroke-width="1" />
    <circle cx="32" cy="24" r="5" fill="#000" />
    <path d="M26 34 L38 34 M28 38 L36 38 M30 42 L34 42" stroke="#000" stroke-width="2" />
  </svg>
{/if}

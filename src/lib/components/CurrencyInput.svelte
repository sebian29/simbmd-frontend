<script lang="ts">
  import Icon from '$lib/components/Icon.svelte'
  import { terbilang } from '$lib/utils/format'

  interface Props {
    id?: string
    name?: string
    value?: number
    placeholder?: string
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    invalid?: boolean
    showTerbilang?: boolean
    class?: string
    onchange?: (val: number) => void
    oninput?: (val: number) => void
  }

  let {
    id,
    name,
    value = $bindable(0),
    placeholder = '0,00',
    disabled = false,
    readonly = false,
    required = false,
    invalid = false,
    showTerbilang = true,
    class: className = '',
    onchange,
    oninput,
  }: Props = $props()

  const ribuan = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
  const lengkap = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const tampilkan = (n: number): string => (n > 0 ? lengkap.format(n) : '')

  /** Teks isian: titik pemisah ribuan, koma pemisah desimal, paling banyak dua angka di belakangnya. */
  const rapikan = (raw: string): { teks: string; angka: number } => {
    const [bulat, ...ekor] = raw.replace(/[^\d,]/g, '').split(',')
    const adaKoma = ekor.length > 0
    const desimal = ekor.join('').slice(0, 2)
    if (!bulat && !adaKoma) return { teks: '', angka: 0 }
    const angka = Number(`${bulat || '0'}.${desimal || '0'}`)
    return { teks: ribuan.format(Number(bulat || '0')) + (adaKoma ? `,${desimal}` : ''), angka }
  }

  let displayString = $state(tampilkan(value))
  let inputEl: HTMLInputElement | null = $state(null)

  // Sinkronisasi bila nilai luar berubah
  $effect(() => {
    if (rapikan(displayString).angka !== value) displayString = tampilkan(value)
  })

  const handleInput = (e: Event & { currentTarget: HTMLInputElement }) => {
    const input = e.currentTarget
    const raw = input.value
    const sebelumKursor = raw.slice(0, input.selectionStart ?? raw.length).replace(/[^\d,]/g, '').length

    const { teks, angka } = rapikan(raw)
    value = angka
    displayString = teks
    input.value = teks

    // Kursor tetap di belakang karakter yang sama walau titik ribuan bergeser.
    let posisi = 0
    for (let i = 0, n = 0; i < teks.length && n < sebelumKursor; i++) {
      if (/[\d,]/.test(teks[i])) n++
      posisi = i + 1
    }
    input.setSelectionRange(posisi, posisi)

    oninput?.(angka)
  }

  const handleBlur = () => (displayString = tampilkan(value))

  const handleChange = () => {
    onchange?.(value)
  }
</script>

<div class="currency-field {className}">
  <div class="currency-input-wrap" class:input--invalid={invalid}>
    <span class="currency-prefix" aria-hidden="true">Rp</span>
    <input
      {id}
      {name}
      bind:this={inputEl}
      type="text"
      inputmode="decimal"
      class="input currency-input mono"
      class:input--invalid={invalid}
      {placeholder}
      {disabled}
      {readonly}
      {required}
      value={displayString}
      oninput={handleInput}
      onchange={handleChange}
      onblur={handleBlur}
    />
  </div>

  {#if showTerbilang && value > 0}
    <div class="currency-terbilang" title="Terbilang">
      <Icon name="info" size={13} />
      <span>Terbilang: {terbilang(value)}</span>
    </div>
  {/if}
</div>

<style>
  .currency-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
  }

  .currency-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
  }

  .currency-prefix {
    position: absolute;
    left: 10px;
    font-size: 13px;
    font-weight: 700;
    color: var(--text-2);
    pointer-events: none;
    user-select: none;
    z-index: 2;
  }

  .currency-input {
    width: 100%;
    padding-left: 36px;
    font-weight: 600;
  }

  .currency-terbilang {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--muted);
    font-style: italic;
    line-height: 1.4;
    padding: 2px 2px 0 2px;
  }

  .currency-terbilang :global(svg) {
    flex-shrink: 0;
    color: var(--brand);
  }
</style>

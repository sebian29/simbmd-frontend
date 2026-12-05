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
    placeholder = '0',
    disabled = false,
    readonly = false,
    required = false,
    invalid = false,
    showTerbilang = true,
    class: className = '',
    onchange,
    oninput,
  }: Props = $props()

  const formatThousand = (num: number): string => {
    if (!num || isNaN(num) || num <= 0) return ''
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num)
  }

  const parseDigits = (raw: string): number => {
    const clean = raw.replace(/[^\d]/g, '')
    if (!clean) return 0
    const parsed = parseInt(clean, 10)
    return isNaN(parsed) ? 0 : parsed
  }

  let displayString = $state(value > 0 ? formatThousand(value) : '')
  let inputEl: HTMLInputElement | null = $state(null)

  // Sinkronisasi bila nilai luar berubah
  $effect(() => {
    const curVal = parseDigits(displayString)
    if (curVal !== value) {
      displayString = value > 0 ? formatThousand(value) : ''
    }
  })

  const handleInput = (e: Event & { currentTarget: HTMLInputElement }) => {
    const input = e.currentTarget
    const raw = input.value
    const cursorPos = input.selectionStart ?? raw.length

    // Hitung berapa digit yang ada sebelum kursor lama
    const digitsBeforeCursor = raw.slice(0, cursorPos).replace(/[^\d]/g, '').length

    const numVal = parseDigits(raw)
    value = numVal

    const formatted = numVal > 0 ? formatThousand(numVal) : ''
    displayString = formatted
    input.value = formatted

    // Hitung posisi kursor baru yang proporsional
    let newCursorPos = 0
    let digitsCount = 0
    for (let i = 0; i < formatted.length; i++) {
      if (/\d/.test(formatted[i])) {
        digitsCount++
      }
      if (digitsCount === digitsBeforeCursor) {
        newCursorPos = i + 1
        break
      }
    }
    if (digitsBeforeCursor === 0) newCursorPos = 0
    if (digitsCount < digitsBeforeCursor) newCursorPos = formatted.length

    input.setSelectionRange(newCursorPos, newCursorPos)

    oninput?.(numVal)
  }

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
      inputmode="numeric"
      class="input currency-input mono"
      class:input--invalid={invalid}
      {placeholder}
      {disabled}
      {readonly}
      {required}
      value={displayString}
      oninput={handleInput}
      onchange={handleChange}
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

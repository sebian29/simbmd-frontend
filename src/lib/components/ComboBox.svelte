<script lang="ts">
  import Icon from './Icon.svelte'

  type OptionGroup<T> = {
    label?: string
    options: T[]
  }

  type Option<T> = {
    value: string
    label: string
    disabled?: boolean
    group?: string
    [key: string]: unknown
  }

  let {
    label = '',
    name = '',
    placeholder = 'Pilih…',
    options = [] as Option<any>[],
    groups = [] as OptionGroup<any>[],
    value = '',
    disabled = false,
    searchable = true,
    onchange,
  }: {
    label?: string
    name?: string
    placeholder?: string
    options?: Option<any>[]
    groups?: OptionGroup<any>[]
    value?: string
    disabled?: boolean
    searchable?: boolean
    onchange?: (detail: { value: string; option: Option<any> }) => void
  } = $props()

  let search = $state('')
  let open = $state(false)
  let highlight = $state(-1)

  const flatOptions = $derived(() => {
    if (groups.length) {
      return groups.flatMap((g) =>
        g.options.map((o) => ({ ...o, _group: g.label ?? '' }))
      )
    }
    return options
  })

  const filtered = $derived(
    flatOptions().filter(
      (o: Option<any>) =>
        !search ||
        String(o.label).toLowerCase().includes(search.toLowerCase()) ||
        String(o.value).toLowerCase().includes(search.toLowerCase()),
    ),
  )

  const selectedLabel = $derived(
    flatOptions().find((o: Option<any>) => o.value === value)?.label ?? '',
  )

  /** Grup setelah disaring kata cari. */
  const shownGroups = $derived(
    groups
      .map((g) => ({ ...g, options: g.options.filter((o) => filtered.some((f: Option<any>) => f.value === o.value)) }))
      .filter((g) => g.options.length > 0),
  )
  const indexOf = (o: Option<any>) => filtered.findIndex((f: Option<any>) => f.value === o.value)

  const toggle = () => {
    if (disabled) return
    open = !open
    if (open) highlight = -1
    else search = ''
  }

  const emitChange = (o: Option<any>) => {
    if (o.disabled) return
    value = o.value
    open = false
    search = ''
    highlight = -1
    onchange?.({ value: o.value, option: o })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown') open = true
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      highlight = Math.min(highlight + 1, filtered.length - 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      highlight = Math.max(highlight - 1, -1)
    } else if (e.key === 'Enter' && highlight >= 0) {
      e.preventDefault()
      if (filtered[highlight]) emitChange(filtered[highlight])
    } else if (e.key === 'Escape') {
      open = false
      search = ''
      highlight = -1
    }
  }
</script>

<div
  class="combobox"
  class:combobox--open={open}
  class:combobox--disabled={disabled}
  onfocusout={(e) => {
    // Tutup hanya bila fokus benar-benar keluar dari komponen.
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      open = false
      search = ''
    }
  }}
>
  {#if label}
    <label class="combobox__label" for={`${name}-input`}>{label}</label>
  {/if}

  <div class="combobox__wrap">
    {#if searchable}
      <input
        type="text"
        id={`${name}-input`}
        class="combobox__input input"
        placeholder={open ? selectedLabel || placeholder : placeholder}
        value={open ? search : selectedLabel}
        onfocus={() => (open = true)}
        onclick={() => (open = true)}
        onkeydown={onKeyDown}
        oninput={(e) => {
          search = e.currentTarget.value
          highlight = -1
          if (!open) open = true
        }}
        disabled={disabled}
        aria-label={label || placeholder}
        aria-haspopup="listbox"
        aria-controls={`${name}-list`}
      />
    {:else}
      <button
        type="button"
        class="combobox__toggle input"
        onclick={toggle}
        disabled={disabled}
        aria-label={label || placeholder}
        aria-expanded={open}
      >
        {selectedLabel}
        <Icon name="chevronDown" size={14} />
      </button>
    {/if}

    <button
      type="button"
      class="combobox__toggle"
      onclick={toggle}
      disabled={disabled}
      aria-label="Buka daftar opsi"
    >
      <Icon name="chevronDown" size={14} />
    </button>
  </div>

  {#if open}
    <ul
      id={`${name}-list`}
      class="combobox__list"
      role="listbox"
      aria-label={label || 'Pilih opsi'}
      onmousedown={(e) => e.preventDefault()}
    >
      {#if filtered.length === 0}
        <li role="none" class="combobox__empty">Tidak ada opsi yang cocok</li>
      {:else if groups.length}
        {#each shownGroups as g (g.label)}
          <li role="none" class="combobox__group">
            <span class="combobox__group__label">{g.label}</span>
            <ul role="group">
              {#each g.options as o (o.value)}
                <li
                  role="option"
                  class="combobox__option"
                  class:combobox__option--active={highlight === indexOf(o)}
                  class:combobox__option--disabled={o.disabled}
                  class:combobox__option--selected={o.value === value}
                  aria-selected={o.value === value ? 'true' : 'false'}
                  aria-disabled={o.disabled ? 'true' : 'false'}
                  tabindex="0"
                  onmousemove={() => (highlight = indexOf(o))}
                  onclick={() => emitChange(o)}
                  onkeydown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      emitChange(o)
                    }
                  }}
                >
                  <div class="combobox__option__text">{o.label}</div>
                  {#if o.disabled}
                    <span class="combobox__option__disabled">Nonaktif</span>
                  {/if}
                </li>
              {/each}
            </ul>
          </li>
        {/each}
      {:else if options.length}
        {#each options as o, i (o.value)}
          <li
            role="option"
            class="combobox__option"
            class:combobox__option--active={highlight === i}
            class:combobox__option--disabled={o.disabled}
            class:combobox__option--selected={o.value === value}
            aria-selected={o.value === value ? 'true' : 'false'}
            aria-disabled={o.disabled ? 'true' : 'false'}
            tabindex="0"
            onmousemove={() => (highlight = i)}
            onclick={() => emitChange(o)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                emitChange(o)
              }
            }}
          >
            <div class="combobox__option__text">{o.label}</div>
            {#if o.disabled}
              <span class="combobox__option__disabled">Nonaktif</span>
            {/if}
          </li>
        {/each}
      {/if}
    </ul>
  {/if}
</div>

<style>
  .combobox { position: relative; display: flex; flex-direction: column; gap: 4px; width: 100%; }
  .combobox__label { font-size: 13px; font-weight: 600; color: var(--text); }
  .combobox__wrap { position: relative; display: flex; align-items: stretch; gap: 0; }
  .combobox__input {
    flex: 1; min-width: 0;
    border-right: 0;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
    height: 38px;
    padding: 0 11px;
    line-height: 1;
  }
  .combobox__toggle {
    display: flex; align-items: center; justify-content: center;
    width: 38px; height: 38px; padding: 0;
    border-left: 0;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    border-top-right-radius: var(--radius-sm);
    border-bottom-right-radius: var(--radius-sm);
    cursor: pointer; background: var(--surface-2);
    border: 1px solid var(--border); border-left: 0; color: var(--text);
    flex-shrink: 0;
    line-height: 1;
    transition: border-color var(--transition), background var(--transition), color var(--transition);
  }
  .combobox__toggle:hover { background: var(--surface); border-color: var(--brand); }
  .combobox__toggle:disabled { cursor: not-allowed; opacity: 0.5; }
  .combobox__toggle:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
  .combobox--disabled .combobox__input,
  .combobox--disabled .combobox__toggle { opacity: 0.5; cursor: not-allowed; }
  .combobox__list {
    position: absolute; top: 100%; left: 0; right: 0; z-index: 50;
    margin: 0; padding: 0; list-style: none;
    border: 1px solid var(--border); border-top: 0;
    border-bottom-left-radius: var(--radius); border-bottom-right-radius: var(--radius);
    background: var(--surface); max-height: 280px; overflow-y: auto;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
  }
  .combobox__group { margin: 0; padding: 0; }
  .combobox__group__label {
    display: block; padding: 6px 12px; font-size: 11px; font-weight: 700;
    color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em;
    border-bottom: 1px solid var(--border-soft);
  }
  .combobox__option {
    display: flex; align-items: center; justify-content: space-between;
    padding: 8px 12px; font-size: 13px; color: var(--text); cursor: pointer;
    border-bottom: 1px solid var(--border-soft);
  }
  .combobox__option:last-child { border-bottom: 0; }
  .combobox__option:hover, .combobox__option--active { background: var(--brand-soft); outline: none; }
  .combobox__option--selected { background: var(--surface-2); font-weight: 600; }
  .combobox__option--disabled { color: var(--muted); cursor: not-allowed; opacity: 0.6; }
  .combobox__option__text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .combobox__option__disabled { font-size: 10.5px; font-weight: 600; color: var(--muted); white-space: nowrap; }
  .combobox__empty { padding: 10px 12px; font-size: 12px; color: var(--muted); text-align: center; }
</style>
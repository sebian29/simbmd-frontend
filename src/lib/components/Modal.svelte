<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  let {
    open = false,
    title = '',
    subtitle = '',
    wide = false,
    onclose,
    children,
    footer,
  }: {
    open?: boolean
    title?: string
    subtitle?: string
    wide?: boolean
    onclose?: () => void
    children?: Snippet
    footer?: Snippet
  } = $props()

  $effect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  })

  const close = () => onclose?.()

  const FOKUS = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)'

  // Fokus masuk ke dialog saat dibuka, lalu kembali ke pemicu saat ditutup.
  const kelolaFokus = (node: HTMLElement) => {
    const asal = document.activeElement as HTMLElement | null
    node.focus()
    const jebak = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const items = [...node.querySelectorAll<HTMLElement>(FOKUS)]
      if (!items.length) return
      const awal = items[0]
      const akhir = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === awal || document.activeElement === node)) {
        e.preventDefault()
        akhir.focus()
      } else if (!e.shiftKey && document.activeElement === akhir) {
        e.preventDefault()
        awal.focus()
      }
    }
    node.addEventListener('keydown', jebak)
    return {
      destroy() {
        node.removeEventListener('keydown', jebak)
        asal?.focus()
      },
    }
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') close() }} />

{#if open}
  <div
    class="modal-backdrop"
    role="presentation"
    onclick={(e) => { if (e.target === e.currentTarget) close() }}
    onkeydown={() => {}}
  >
    <div class="modal" class:modal--wide={wide} role="dialog" aria-modal="true" aria-label={title} tabindex="-1" use:kelolaFokus>
      <div class="modal__head">
        <div>
          <div class="modal__title">{title}</div>
          {#if subtitle}<div class="modal__sub">{subtitle}</div>{/if}
        </div>
        <button class="btn btn--ghost btn--icon btn--sm" onclick={close} aria-label="Tutup">
          <Icon name="x" size={16} />
        </button>
      </div>
      <div class="modal__body">
        {@render children?.()}
      </div>
      {#if footer}
        <div class="modal__foot">
          {@render footer()}
        </div>
      {/if}
    </div>
  </div>
{/if}

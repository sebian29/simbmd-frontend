<script lang="ts">
  import Icon from './Icon.svelte'
  import type { IconName } from './icons'

  let {
    title,
    subtitle = '',
    icon,
    breadcrumbs = [],
    children,
  }: {
    title: string
    subtitle?: string
    icon?: IconName
    breadcrumbs?: { label: string; href?: string }[]
    children?: import('svelte').Snippet
  } = $props()
</script>

<div class="page-head">
  <div>
    {#if breadcrumbs.length}
      <nav class="breadcrumb" aria-label="Breadcrumb">
        {#each breadcrumbs as crumb, i}
          {#if crumb.href}
            <a href={crumb.href}>{crumb.label}</a>
          {:else}
            <span>{crumb.label}</span>
          {/if}
          {#if i < breadcrumbs.length - 1}<span class="breadcrumb__sep">/</span>{/if}
        {/each}
      </nav>
    {/if}
    <div class="page-head__title">
      {#if icon}
        <div class="stat__icon" style="width:38px;height:38px">
          <Icon name={icon} size={19} />
        </div>
      {/if}
      <div>
        <h1>{title}</h1>
        {#if subtitle}<p class="page-head__sub">{subtitle}</p>{/if}
      </div>
    </div>
  </div>
  {#if children}
    <div class="page-head__actions">
      {@render children()}
    </div>
  {/if}
</div>

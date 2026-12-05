<script lang="ts">
  let {
    data,
    height = 148,
    formatter = (value: number) => String(value),
  }: {
    data: { label: string; value: number }[]
    height?: number
    formatter?: (value: number) => string
  } = $props()

  const max = $derived(Math.max(...data.map((d) => d.value), 1))
</script>

<div class="bar-chart" style="height:{height}px">
  {#each data as item (item.label)}
    <div class="bar-chart__col">
      <div class="bar-chart__value">{formatter(item.value)}</div>
      <div class="bar-chart__track">
        <div
          class="bar-chart__bar"
          style="height:{Math.max(3, (item.value / max) * 100)}%"
          title="{item.label}: {formatter(item.value)}"
        ></div>
      </div>
      <div class="bar-chart__label">{item.label}</div>
    </div>
  {/each}
</div>

<style>
  .bar-chart {
    display: flex;
    align-items: stretch;
    gap: 10px;
    padding-top: 4px;
  }
  .bar-chart__col {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .bar-chart__value {
    font-size: 10.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .bar-chart__track {
    flex: 1;
    width: 100%;
    max-width: 42px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    border-radius: 5px;
    background: var(--surface-2);
    padding: 3px;
  }
  .bar-chart__bar {
    width: 100%;
    border-radius: 4px;
    background: linear-gradient(180deg, #60a5fa, var(--brand));
    transition: height 400ms ease;
  }
  .bar-chart__label {
    font-size: 11px;
    color: var(--text-2);
    white-space: nowrap;
  }
</style>

<script lang="ts">
  import type { WorkflowStatus } from '$lib/types'
  import { WORKFLOW_STATUS_LABEL } from '$lib/types'
  import { workflowStageIndex } from '$lib/workflow'
  import Icon from './Icon.svelte'

  let { status }: { status: WorkflowStatus } = $props()

  const STEPS: WorkflowStatus[] = ['DRAFT', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'SELESAI']
  const rejected = $derived(status === 'DITOLAK')
  const current = $derived(workflowStageIndex(status))

  const stateOf = (index: number): 'done' | 'current' | 'todo' => {
    if (index < current) return 'done'
    if (index === current) return 'current'
    return 'todo'
  }
</script>

{#if rejected}
  <div class="workflow-steps">
    {#each ['DRAFT', 'DIAJUKAN', 'DITOLAK'] as step, index (step)}
      {@const state = index < 2 ? 'done' : 'rejected'}
      <div class="workflow-step workflow-step--{state}">
        <div class="workflow-step__dot">
          {#if state === 'done'}<Icon name="check" size={11} />{:else}<Icon name="x" size={11} />{/if}
        </div>
        <div class="workflow-step__label">{WORKFLOW_STATUS_LABEL[step as WorkflowStatus]}</div>
      </div>
    {/each}
  </div>
{:else}
  <div class="workflow-steps">
    {#each STEPS as step, index (step)}
      {@const state = stateOf(index)}
      <div class="workflow-step workflow-step--{state}">
        <div class="workflow-step__dot">
          {#if state === 'done'}<Icon name="check" size={11} />{:else}{index + 1}{/if}
        </div>
        <div class="workflow-step__label">{WORKFLOW_STATUS_LABEL[step]}</div>
      </div>
    {/each}
  </div>
{/if}

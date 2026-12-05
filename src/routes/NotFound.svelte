<script lang="ts">
  import Icon from '$lib/components/Icon.svelte'
  import { router } from '$lib/router.svelte'
</script>

<div class="card" style="max-width:620px;margin:8vh auto">
  <div class="card__body">
    <div class="empty" style="padding:32px 12px">
      <div class="empty__icon" style="width:56px;height:56px;color:var(--warning);background:var(--warning-soft)">
        <Icon name="alert" size={26} />
      </div>
      <h1 style="margin-top:6px;font-size:18px">Halaman tidak ditemukan</h1>
      <p class="empty__desc">
        Alamat <span class="mono">{router.path}</span> tidak tersedia atau telah dipindahkan.
      </p>
      <div class="row gap-8 mt-16">
        <button class="btn" onclick={() => history.back()}>
          <Icon name="arrowLeft" size={15} /> Kembali
        </button>
        <a class="btn btn--primary" href="#/">
          <Icon name="home" size={15} /> Ke Dashboard
        </a>
      </div>
    </div>
  </div>
</div>

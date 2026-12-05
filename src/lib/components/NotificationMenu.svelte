<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { workspaceScopeMatches } from '$lib/workflow'
  import Icon from './Icon.svelte'

  interface Pemberitahuan {
    title: string
    desc: string
    path: string
    level: 'danger' | 'warning' | 'info'
  }

  const HARI = 86_400_000

  let daftar = $state<Pemberitahuan[]>([])
  let loading = $state(true)
  let error = $state(false)

  const milikSaya = (skpdNama: string) => workspaceScopeMatches(auth.user?.role, skpdNama, auth.user?.skpdNama)

  const muat = async () => {
    loading = true
    error = false
    try {
      const [tugas, pemanfaatan, opname] = await Promise.all([
        api.workflow.list({ scope: 'mine', size: 1 }),
        api.utilization.list({ size: 200 }),
        api.inventory.opname({ size: 200 }),
      ])
      const sekarang = Date.now()
      const hasil: Pemberitahuan[] = []

      const opnameTerbuka = opname.content.filter((o) => o.status !== 'SELESAI' && milikSaya(o.skpdNama))
      const lewat = opnameTerbuka.filter((o) => new Date(o.deadline).getTime() < sekarang).length
      const dekat = opnameTerbuka.filter((o) => {
        const sisa = new Date(o.deadline).getTime() - sekarang
        return sisa >= 0 && sisa <= 14 * HARI
      }).length
      if (lewat) {
        hasil.push({ title: 'Opname melewati tenggat', desc: `${lewat} sesi belum selesai`, path: '/penatausahaan', level: 'danger' })
      }
      if (dekat) {
        hasil.push({ title: 'Tenggat opname dekat', desc: `${dekat} sesi dalam 14 hari`, path: '/penatausahaan', level: 'warning' })
      }

      const berakhir = pemanfaatan.content.filter((u) => {
        const sisa = new Date(u.periodeSelesai).getTime() - sekarang
        return u.status === 'BERJALAN' && milikSaya(u.skpdNama) && sisa >= 0 && sisa <= 30 * HARI
      }).length
      if (berakhir) {
        hasil.push({ title: 'Perjanjian pemanfaatan akan berakhir', desc: `${berakhir} perjanjian dalam 30 hari`, path: '/pemanfaatan', level: 'warning' })
      }

      if (tugas.page.totalElements) {
        hasil.push({ title: 'Dokumen menunggu tindakan Anda', desc: `${tugas.page.totalElements} dokumen di alur kerja`, path: '/alur-kerja', level: 'info' })
      }
      daftar = hasil
    } catch {
      error = true
    } finally {
      loading = false
    }
  }

  const saatDibuka = (e: Event & { currentTarget: HTMLDetailsElement }) => {
    if (e.currentTarget.open && !loading) muat()
  }

  onMount(muat)
</script>

<details class="dropdown" ontoggle={saatDibuka}>
  <summary class="topbar__icon-btn" aria-label={daftar.length ? `Notifikasi, ${daftar.length} perlu perhatian` : 'Notifikasi'}>
    <Icon name="bell" />
    {#if daftar.length}<span class="topbar__dot"></span>{/if}
  </summary>
  <div class="dropdown__panel">
    <div class="dropdown__head">
      <span class="strong">Notifikasi</span>
    </div>
    {#if error}
      <div class="dropdown__item" role="alert">
        <span class="grow">Notifikasi gagal dimuat.</span>
        <button type="button" class="btn btn--sm" onclick={muat}>Coba lagi</button>
      </div>
    {:else if loading && !daftar.length}
      <div class="dropdown__item" aria-busy="true">Memuat notifikasi…</div>
    {:else}
      {#each daftar as note (note.title)}
        <a class="dropdown__item" href={`#${note.path}`}>
          <span class="alert-row__icon alert-row__icon--{note.level}" style="width:28px;height:28px;flex:none">
            <Icon name="alert" size={14} />
          </span>
          <span class="grow">
            <span class="dropdown__item-title">{note.title}</span>
            <span class="dropdown__item-desc">{note.desc}</span>
          </span>
        </a>
      {:else}
        <div class="dropdown__item">Tidak ada yang perlu ditindaklanjuti.</div>
      {/each}
    {/if}
  </div>
</details>

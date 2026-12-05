<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import type { DashboardSummary } from '$lib/types'
  import { config } from '$lib/config'
  import { auth } from '$lib/stores/auth.svelte'
  import { formatNumber, formatRupiah, formatRupiahCompact, formatRelative, formatPercent } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import StatCard from '$lib/components/StatCard.svelte'
  import DonutChart from '$lib/components/DonutChart.svelte'
  import BarChart from '$lib/components/BarChart.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import KelengkapanData from '$lib/components/KelengkapanData.svelte'

  let summary = $state<DashboardSummary | null>(null)
  let loading = $state(true)
  let error = $state('')
  let status = $state<'cek' | 'up' | 'down'>('cek')

  const cekStatus = async () => {
    status = 'cek'
    try {
      status = (await api.health()).status === 'UP' ? 'up' : 'down'
    } catch {
      status = 'down'
    }
  }

  const KIB_COLORS = ['#2563eb', '#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#db2777', '#64748b', '#a16207']

  const load = async () => {
    loading = true
    error = ''
    try {
      summary = await api.dashboard.summary()
    } catch (err) {
      error = (err as { messageForUser?: string; message?: string }).messageForUser
        ?? (err as Error).message
        ?? 'Gagal memuat ringkasan.'
    } finally {
      loading = false
    }
  }

  onMount(() => {
    load()
    cekStatus()
  })

  const kibData = $derived(
    (summary?.perKib ?? []).map((item, i) => ({
      label: item.kib.length > 1 ? item.label : `KIB ${item.kib}: ${item.label}`,
      value: item.jumlah,
      color: KIB_COLORS[i % KIB_COLORS.length],
    })),
  )

  const maxSkpd = $derived(
    Math.max(...(summary?.perSkpd ?? []).map((s) => s.nilai), 1),
  )

  const hariIni = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date())

  const persen = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0)
</script>

<PageHeader
  title="Dashboard"
  subtitle={`Ringkasan pengelolaan BMD ${config.instansi} · Tahun Anggaran ${config.tahunAnggaran}`}
  icon="dashboard"
  breadcrumbs={[{ label: 'Beranda' }, { label: 'Dashboard' }]}
>
  <button class="btn btn--ghost btn--sm" onclick={load} disabled={loading}>
    <Icon name="refresh" size={15} /> Muat ulang
  </button>
  <a class="btn btn--primary btn--sm" href="#/aset/baru">
    <Icon name="plus" size={15} /> Tambah Aset
  </a>
</PageHeader>

<KelengkapanData />

{#if error}
  <div class="note note--danger mb-16">
    <Icon name="alert" />
    <div class="grow">
      <div class="strong">Tidak dapat memuat dashboard</div>
      <div>{error}</div>
    </div>
    <button class="btn btn--sm" onclick={load}>Coba lagi</button>
  </div>
{/if}

{#if loading && !summary}
  <div class="stat-grid mb-16">
    {#each Array(4) as _, i (i)}
      <div class="card card__body">
        <div class="skeleton" style="height:12px;width:45%"></div>
        <div class="skeleton mt-16" style="height:24px;width:65%"></div>
        <div class="skeleton mt-8" style="height:10px;width:40%"></div>
      </div>
    {/each}
  </div>
  <div class="dash-grid">
    <div class="card card__body"><div class="skeleton" style="height:220px"></div></div>
    <div class="card card__body"><div class="skeleton" style="height:220px"></div></div>
  </div>
{:else if summary}
  <div class="card card__body mb-16" style="padding:16px 18px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
    <div class="row gap-12">
      <span class="avatar avatar--lg avatar--square">
        <Icon name="building" size={22} />
      </span>
      <div>
        <div class="strong" style="font-size:14.5px">Selamat datang, {auth.user?.nama}</div>
        <div class="text-sm text-muted">
          {hariIni} · {summary.totalSkpd} SKPD terdaftar · {formatNumber(summary.totalAset)} unit aset tercatat
        </div>
      </div>
    </div>
    <div class="row gap-8 hide-sm">
      {#if status === 'up'}
        <span class="badge badge--success">Backend merespons</span>
      {:else if status === 'down'}
        <span class="badge badge--warning">Backend tidak merespons</span>
      {/if}
      <span class="badge badge--outline">TA {config.tahunAnggaran}</span>
    </div>
  </div>

  <div class="stat-grid mb-16">
    <StatCard
      label="Total Aset"
      value={formatNumber(summary.totalAset)}
      icon="box"
      meta={`+${summary.asetBaruTahunIni} perolehan tahun ini`}
    />
    <StatCard
      label="Nilai Perolehan"
      value={formatRupiahCompact(summary.totalNilaiPerolehan)}
      icon="coins"
      tone="info"
      meta={formatRupiah(summary.totalNilaiPerolehan)}
    />
    <StatCard
      label="Nilai Buku"
      value={formatRupiahCompact(summary.totalNilaiBuku)}
      icon="scale"
      tone="success"
      meta={`Penyusutan ${formatRupiahCompact(summary.totalPenyusutan)}`}
    />
    <StatCard
      label="Aset Rusak Berat"
      value={formatNumber(summary.asetRusak)}
      icon="alert"
      tone="danger"
      meta={`${formatNumber(summary.asetIdle)} aset idle`}
    />
  </div>

  <div class="dash-grid mb-16">
    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Komposisi Aset per Golongan</div>
          <div class="card__sub">Klasifikasi KIB sesuai Permendagri 47/2021</div>
        </div>
        <a class="btn btn--ghost btn--sm" href="#/aset">Lihat data <Icon name="chevronRight" size={14} /></a>
      </div>
      <div class="card__body">
        <div class="row gap-24" style="align-items:center;flex-wrap:wrap">
          <DonutChart
            data={kibData}
            centerLabel="Total Aset"
            centerValue={formatNumber(summary.totalAset)}
          />
          <div class="grow col gap-8" style="min-width:240px">
            {#each summary.perKib as item, i (item.kib)}
              <div class="row row--between text-sm">
                <span class="row gap-8">
                  <span class="legend-swatch" style="background:{KIB_COLORS[i % KIB_COLORS.length]}"></span>
                  <span>{#if item.kib.length === 1}<strong>{item.kib}</strong> · {/if}{item.label}</span>
                </span>
                <span class="row gap-8">
                  <strong class="mono">{item.jumlah}</strong>
                  <span class="text-muted" style="min-width:74px;text-align:right">{formatRupiahCompact(item.nilai)}</span>
                </span>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Tren Perolehan Aset</div>
          <div class="card__sub">Jumlah unit per tahun perolehan</div>
        </div>
        <span class="badge badge--brand badge--sm">6 tahun</span>
      </div>
      <div class="card__body">
        <BarChart
          data={summary.trenPerolehan.map((t) => ({ label: String(t.tahun), value: t.jumlah }))}
          formatter={(v) => formatNumber(v)}
          height={188}
        />
      </div>
      <div class="card__foot row row--between text-sm">
        <span class="text-muted">Total nilai 6 tahun terakhir</span>
        <strong>{formatRupiahCompact(summary.trenPerolehan.reduce((s, t) => s + t.nilai, 0))}</strong>
      </div>
    </div>
  </div>

  <div class="dash-grid dash-grid--equal mb-16">
    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Nilai Aset per SKPD</div>
          <div class="card__sub">7 SKPD dengan nilai aset terbesar</div>
        </div>
      </div>
      <div class="card__body">
        <div class="bar-list">
          {#each summary.perSkpd as skpd (skpd.nama)}
            <div class="bar-row">
              <span class="bar-row__label" title={skpd.nama}>{skpd.nama}</span>
              <span class="bar-row__track">
                <span class="bar-row__fill" style="width:{Math.max(2, (skpd.nilai / maxSkpd) * 100)}%"></span>
              </span>
              <span class="bar-row__value">{formatRupiahCompact(skpd.nilai)}</span>
            </div>
          {/each}
        </div>
      </div>
      <div class="card__foot text-sm text-muted">
        Nilai berdasarkan harga perolehan seluruh aset aktif.
      </div>
    </div>

    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Peringatan &amp; Tindak Lanjut</div>
          <div class="card__sub">{summary.alerts.length} hal membutuhkan perhatian</div>
        </div>
        <span class="badge badge--danger badge--sm">Prioritas</span>
      </div>
      <div class="card__body card__body--flush">
        {#each summary.alerts as alert (alert.id)}
          <div class="alert-row">
            <div class="alert-row__icon alert-row__icon--{alert.level.toLowerCase()}">
              <Icon name="alert" size={15} />
            </div>
            <div class="grow">
              <div class="row row--between gap-8">
                <span class="alert-row__title">{alert.judul}</span>
                <span class="text-xs text-muted nowrap">{formatRelative(alert.tanggal)}</span>
              </div>
              <div class="alert-row__msg">{alert.pesan}</div>
              <span class="badge badge--outline badge--sm" style="margin-top:6px">{alert.modul}</span>
            </div>
          </div>
        {/each}
      </div>
    </div>
  </div>

  <div class="dash-grid">
    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Aktivitas Terbaru</div>
          <div class="card__sub">Jejak audit pengelolaan aset</div>
        </div>
        <a class="btn btn--ghost btn--sm" href="#/penatausahaan">Semua</a>
      </div>
      <div class="card__body">
        <div class="timeline">
          {#each summary.aktivitas as activity (activity.id)}
            <div class="timeline__item">
              <span class="timeline__dot"></span>
              <div class="timeline__title">
                {activity.aktor} <span class="text-muted" style="font-weight:400">{activity.aksi}</span>
                <span class="strong">{activity.objek}</span>
              </div>
              <div class="timeline__meta">
                {formatRelative(activity.waktu)} · <span class="badge badge--outline badge--sm">{activity.modul}</span>
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Progres Penatausahaan</div>
          <div class="card__sub">Kepatuhan periode berjalan</div>
        </div>
      </div>
      <div class="card__body col gap-16">
        <div>
          <div class="row row--between text-sm mb-8">
            <span class="text-2">Opname fisik Semester II</span>
            <strong>{formatPercent(summary.opnameProgress)}</strong>
          </div>
          <div class="progress">
            <div class="progress__bar" style="width:{summary.opnameProgress}%"></div>
          </div>
        </div>
        <div>
          <div class="row row--between text-sm mb-8">
            <span class="text-2">RKBMD disetujui</span>
            <strong>{formatPercent(persen(summary.rkbmDisetujui, summary.rkbmTotal))}</strong>
          </div>
          <div class="progress">
            <div class="progress__bar progress__bar--success" style="width:{persen(summary.rkbmDisetujui, summary.rkbmTotal)}%"></div>
          </div>
          <div class="text-xs text-muted mt-8">
            {summary.rkbmDisetujui} dari {summary.rkbmTotal} usulan tahun {config.tahunAnggaran}
          </div>
        </div>
        <div>
          <div class="row row--between text-sm mb-8">
            <span class="text-2">Aset dalam kondisi baik</span>
            <strong>{formatPercent(persen(summary.totalAset - summary.asetRusak, summary.totalAset))}</strong>
          </div>
          <div class="progress">
            <div class="progress__bar progress__bar--warning" style="width:{persen(summary.totalAset - summary.asetRusak, summary.totalAset)}%"></div>
          </div>
        </div>
        <div class="note">
          <Icon name="info" />
          <span>Data disinkronkan dari modul penatausahaan. Lakukan opname berkala untuk menjaga akurasi.</span>
        </div>
      </div>
    </div>
  </div>
{/if}

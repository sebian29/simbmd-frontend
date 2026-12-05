<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { config } from '$lib/config'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { KIB_REF, ROLE_LABEL, type Skpd, type TutupBuku, type TutupBukuAksi, type TutupBukuPosisi } from '$lib/types'
  import { POS_NON_KIB_LABEL } from '$lib/reklasifikasi'
  import { TAHAP_TUTUP_BUKU, aksiTutupBuku, pengajuanBerjalan, posisiBerubah } from '$lib/tutup-buku'
  import { formatDateTime, formatNumber, formatRupiah } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import Icon from '$lib/components/Icon.svelte'

  let skpdList = $state<Skpd[]>([])
  let berjalan = $state<TutupBuku[]>([])
  let posisi = $state<TutupBukuPosisi | null>(null)
  let skpdId = $state('')
  let loading = $state(true)
  let error = $state('')
  let aksi = $state<TutupBukuAksi | null>(null)
  let catatan = $state('')
  let paham = $state(false)
  let saving = $state(false)

  const terikatSkpd = $derived(auth.hasRole('PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'))

  /* Pengajuan terakhir untuk tahun yang sedang ditutup, atau penutupan terakhir. */
  const pengajuan = $derived(posisi?.daftar.find((t) => t.tahun === posisi?.tahun))
  const aktif = $derived(pengajuan && pengajuanBerjalan(pengajuan) ? pengajuan : undefined)
  const tersedia = $derived(posisi ? aksiTutupBuku(auth.user, posisi.skpdNama, aktif) : [])
  const berubah = $derived(Boolean(aktif && posisi && posisiBerubah(aktif.ringkasan, posisi.ringkasan)))
  const ringkasan = $derived(aktif?.ringkasan ?? posisi?.ringkasan)
  const belumBerjalan = $derived(Boolean(posisi && posisi.tahun > config.tahunAnggaran))
  const sebelumAkhirTahun = $derived(Boolean(posisi && new Date() < new Date(posisi.tahun, 11, 31)))

  const menungguSaya = $derived(
    berjalan.filter((t) => aksiTutupBuku(auth.user, t.skpdNama, t).length > 0),
  )

  const jejak = (tahap: TutupBukuAksi) => pengajuan?.riwayat.find((r) => r.aksi === tahap)
  const tahapBerikut = $derived(
    !aktif ? 'AJUKAN' : aktif.status === 'DIAJUKAN' ? 'VERIFIKASI' : 'SETUJUI',
  )
  const penolakan = $derived(
    pengajuan?.status === 'DITOLAK' ? pengajuan.riwayat.find((r) => r.aksi === 'TOLAK') : undefined,
  )

  const LABEL_AKSI: Record<TutupBukuAksi, string> = {
    AJUKAN: 'Ajukan tutup buku',
    VERIFIKASI: 'Verifikasi',
    SETUJUI: 'Setujui dan tutup buku',
    TOLAK: 'Tolak',
  }

  const pesan = (err: unknown) =>
    (err as { messageForUser?: string; message?: string }).messageForUser ?? 'Permintaan gagal diproses.'

  const muat = async () => {
    loading = true
    error = ''
    try {
      if (!skpdList.length) skpdList = await api.master.skpd()
      if (!skpdId) {
        const milikSaya = skpdList.find((s) => s.nama === auth.user?.skpdNama)
        skpdId = milikSaya?.id ?? (terikatSkpd ? '' : skpdList[0]?.id ?? '')
      }
      berjalan = await api.tutupBuku.berjalan()
      posisi = skpdId ? await api.tutupBuku.posisi(skpdId) : null
    } catch (err) {
      error = pesan(err)
    } finally {
      loading = false
    }
  }

  const pilihSkpd = (id: string) => {
    skpdId = id
    muat()
  }

  const buka = (pilihan: TutupBukuAksi) => {
    aksi = pilihan
    catatan = ''
    paham = false
  }

  const kirim = async () => {
    if (!aksi || !posisi) return
    saving = true
    try {
      if (aksi === 'AJUKAN') {
        await api.tutupBuku.ajukan({ skpdId: posisi.skpdId, tahun: posisi.tahun, catatan })
        toast.success('Pengajuan tutup buku terkirim ke Admin BMD.')
      } else if (aktif) {
        const hasil = await api.tutupBuku.tindak(aktif.id, aksi, catatan)
        toast.success(
          hasil.status === 'SELESAI'
            ? `Buku ${hasil.tahun} ditutup. Saldo awal ${hasil.tahun + 1} tercatat.`
            : hasil.status === 'DITOLAK'
              ? 'Pengajuan ditolak.'
              : 'Terverifikasi dan diteruskan ke Kepala SKPD.',
        )
      }
      aksi = null
    } catch (err) {
      toast.error(pesan(err))
      aksi = null
    } finally {
      saving = false
      await muat()
    }
  }

  onMount(muat)
</script>

<PageHeader
  title="Tutup Buku"
  subtitle="Total nilai aset akhir tahun menjadi saldo awal tahun berikutnya"
  icon="lock"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Tutup Buku' }]}
/>

{#if menungguSaya.length}
  <section class="card mb-16" aria-label="Menunggu tindakan Anda">
    <div class="card__head"><div class="card__title">Menunggu tindakan Anda</div></div>
    <ul class="antrean">
      {#each menungguSaya as item (item.id)}
        <li>
          <span>
            <strong>{item.skpdNama}</strong>, tahun {item.tahun},
            {formatRupiah(item.ringkasan.totalNilaiPerolehan)}
          </span>
          <button type="button" class="btn" onclick={() => pilihSkpd(item.skpdId)}>Buka pengajuan</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if !terikatSkpd && skpdList.length}
  <div class="field mb-16 pilih-skpd">
    <label class="field__label" for="tb-skpd">SKPD</label>
    <select id="tb-skpd" class="select" value={skpdId} onchange={(e) => pilihSkpd(e.currentTarget.value)}>
      {#each skpdList as skpd (skpd.id)}
        <option value={skpd.id}>{skpd.nama}</option>
      {/each}
    </select>
  </div>
{/if}

{#if loading}
  <div class="card card__body" aria-busy="true">
    <div class="skeleton" style="height:20px;width:40%"></div>
    <div class="skeleton mt-16" style="height:48px"></div>
    <div class="skeleton mt-16" style="height:160px"></div>
  </div>
{:else if error}
  <div class="note note--danger" role="alert">
    <Icon name="alert" />
    <div class="grow">{error}</div>
    <button type="button" class="btn" onclick={muat}>Coba lagi</button>
  </div>
{:else if !posisi || !ringkasan}
  <div class="empty card">
    <div class="empty__title">Akun Anda belum terhubung ke SKPD</div>
    <div class="empty__desc">Minta Admin BMD melengkapi SKPD pada data pengguna.</div>
  </div>
{:else}
  {#if posisi.saldoAwal}
    <section class="card card__body mb-16 saldo" aria-label="Saldo awal">
      <span>Saldo awal {posisi.saldoAwal.tahun}, {posisi.skpdNama}</span>
      <strong>{formatRupiah(posisi.saldoAwal.nilai)}</strong>
      <span>
        {formatNumber(posisi.saldoAwal.jumlahAset)} aset dari tutup buku {posisi.tahunTerakhirDitutup}.
        Data nilai sampai tahun {posisi.tahunTerakhirDitutup} sudah dikunci.
      </span>
    </section>
  {/if}

  {#if posisi.daftar.some((t) => !pengajuanBerjalan(t))}
    <details class="card card__body mb-16 riwayat">
      <summary>Riwayat pengajuan {posisi.skpdNama}</summary>
      {#each posisi.daftar.filter((t) => !pengajuanBerjalan(t)) as item (item.id)}
        <h2 class="card__title mt-16">
          Tahun {item.tahun}: {item.status === 'SELESAI' ? 'ditutup' : 'ditolak'},
          {formatRupiah(item.ringkasan.totalNilaiPerolehan)}
        </h2>
        <ul>
          {#each item.riwayat as r (r.aksi)}
            <li>
              {LABEL_AKSI[r.aksi]}: {r.oleh} ({ROLE_LABEL[r.role]}), {formatDateTime(r.at)}{r.catatan ? `. ${r.catatan}` : ''}
            </li>
          {/each}
        </ul>
      {/each}
    </details>
  {/if}

  {#if belumBerjalan}
    <div class="note">
      <Icon name="info" />
      <div>Tahun {posisi.tahun} belum dapat ditutup. Tahun anggaran berjalan saat ini {config.tahunAnggaran}.</div>
    </div>
  {:else}
    <section class="card mb-16">
      <div class="card__head">
        <div>
          <h2 class="card__title">Tutup buku {posisi.tahun}</h2>
          <div class="card__sub">{posisi.skpdNama}</div>
        </div>
      </div>
      <div class="card__body">
        <ol class="jenjang">
          {#each TAHAP_TUTUP_BUKU as tahap, i (tahap.aksi)}
            {@const r = penolakan ? undefined : jejak(tahap.aksi)}
            <li class:selesai={r} class:giliran={!r && tahap.aksi === tahapBerikut} aria-current={!r && tahap.aksi === tahapBerikut ? 'step' : undefined}>
              <span class="jenjang__no">
                {#if r}<Icon name="check" size={14} />{:else}{i + 1}{/if}
              </span>
              <span>
                <strong>{tahap.label}</strong>
                <span class="jenjang__ket">
                  {#if r}
                    {r.oleh}, {formatDateTime(r.at)}{r.catatan ? `. ${r.catatan}` : ''}
                  {:else if tahap.aksi === tahapBerikut}
                    Menunggu {tahap.peran}
                  {:else}
                    {tahap.peran}
                  {/if}
                </span>
              </span>
            </li>
          {/each}
        </ol>

        {#if penolakan}
          <div class="note note--danger mb-16">
            <Icon name="alert" />
            <div>Pengajuan sebelumnya ditolak {penolakan.oleh}: {penolakan.catatan}</div>
          </div>
        {/if}
        {#if berubah}
          <div class="note note--danger mb-16" role="alert">
            <Icon name="alert" />
            <div>
              Data aset berubah sejak diajukan (kini {formatNumber(posisi.ringkasan.jumlahAset)} aset,
              {formatRupiah(posisi.ringkasan.totalNilaiPerolehan)}). Tolak lalu ajukan ulang.
            </div>
          </div>
        {/if}

        <div class="calon">
          <span>Calon saldo awal {posisi.tahun + 1}</span>
          <strong>{formatRupiah(ringkasan.totalNilaiPerolehan)}</strong>
          <span>
            Nilai perolehan {formatNumber(ringkasan.jumlahAset)} aset. Akumulasi penyusutan
            {formatRupiah(ringkasan.totalAkumulasiPenyusutan)}, nilai buku {formatRupiah(ringkasan.totalNilaiBuku)}.
          </span>
        </div>

        {#if ringkasan.perKib.length}
          <div class="table-wrap mt-16">
            <table class="table table--compact">
              <thead>
                <tr><th scope="col">Golongan</th><th scope="col" class="angka">Aset</th><th scope="col" class="angka">Nilai perolehan</th></tr>
              </thead>
              <tbody>
                {#each ringkasan.perKib as baris (baris.kib)}
                  <tr>
                    <td>{baris.kib === 'LAIN' || baris.kib === 'SEJARAH' ? POS_NON_KIB_LABEL[baris.kib] : `KIB ${baris.kib}, ${KIB_REF[baris.kib].nama}`}</td>
                    <td class="angka">{formatNumber(baris.jumlah)}</td>
                    <td class="angka">{formatRupiah(baris.nilai)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="field__hint mt-16">Belum ada aset tercatat sampai {posisi.tahun}, jadi belum ada yang bisa ditutup.</p>
        {/if}
      </div>

      <div class="aksi">
        {#if tersedia.length}
          {#if tersedia.includes('TOLAK')}
            <button type="button" class="btn btn--lg btn--danger-soft" onclick={() => buka('TOLAK')}>Tolak</button>
          {/if}
          {#each tersedia.filter((a) => a !== 'TOLAK') as pilihan (pilihan)}
            <button
              type="button"
              class="btn btn--lg btn--primary"
              disabled={berubah || ringkasan.jumlahAset === 0}
              onclick={() => buka(pilihan)}
            >
              {LABEL_AKSI[pilihan]}
            </button>
          {/each}
        {:else}
          <span class="field__hint">
            Tidak ada tindakan untuk akun Anda ({auth.user ? ROLE_LABEL[auth.user.role] : ''}) pada tahap ini.
            Satu orang hanya boleh mengisi satu jenjang.
          </span>
        {/if}
      </div>
    </section>
  {/if}
{/if}

<Modal
  open={aksi !== null}
  title={aksi ? `${LABEL_AKSI[aksi]} ${posisi?.tahun ?? ''}` : ''}
  subtitle={posisi?.skpdNama ?? ''}
  onclose={() => !saving && (aksi = null)}
>
  {#if aksi && ringkasan && posisi}
    {#if aksi !== 'TOLAK'}
      <p>
        Saldo awal {posisi.tahun + 1}: <strong>{formatRupiah(ringkasan.totalNilaiPerolehan)}</strong>
        dari {formatNumber(ringkasan.jumlahAset)} aset.
      </p>
    {/if}
    {#if aksi === 'SETUJUI'}
      <p class="mt-8">
        Ini persetujuan terakhir. Buku {posisi.tahun} langsung ditutup, nilai pada periode itu dikunci,
        dan tindakan ini tidak dapat dibatalkan dari aplikasi.
      </p>
    {/if}
    {#if aksi === 'AJUKAN' && sebelumAkhirTahun}
      <p class="mt-8 peringatan">Tahun {posisi.tahun} belum berakhir. Pastikan seluruh transaksi sudah dicatat.</p>
    {/if}
    <div class="field mt-16">
      <label class="field__label" for="tb-catatan">
        {aksi === 'TOLAK' ? 'Alasan penolakan' : 'Catatan (opsional)'}
        {#if aksi === 'TOLAK'}<span class="req">*</span>{/if}
      </label>
      <textarea id="tb-catatan" class="textarea" rows="3" bind:value={catatan}></textarea>
    </div>
    {#if aksi !== 'TOLAK'}
      <label class="checkbox mt-16">
        <input type="checkbox" bind:checked={paham} />
        <span>Saya sudah memeriksa jumlah aset dan nilainya.</span>
      </label>
    {/if}
  {/if}
  {#snippet footer()}
    <button type="button" class="btn" disabled={saving} onclick={() => (aksi = null)}>Batal</button>
    <button
      type="button"
      class="btn {aksi === 'TOLAK' ? 'btn--danger' : 'btn--primary'}"
      disabled={saving || (aksi === 'TOLAK' ? !catatan.trim() : !paham)}
      onclick={kirim}
    >
      {saving ? 'Memproses…' : aksi ? LABEL_AKSI[aksi] : ''}
    </button>
  {/snippet}
</Modal>

<style>
  .riwayat summary {
    cursor: pointer;
    min-height: 44px;
    align-content: center;
  }
  .riwayat li {
    font-size: 12.5px;
    color: var(--text-2);
    margin-top: 4px;
  }
  .antrean li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 18px;
    border-top: 1px solid var(--border);
  }
  .antrean .btn {
    min-height: 44px;
  }
  .pilih-skpd {
    max-width: 420px;
  }
  .pilih-skpd .select {
    min-height: 44px;
  }
  .saldo,
  .calon {
    display: grid;
    gap: 2px;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }
  .saldo strong,
  .calon strong {
    font-size: clamp(22px, 5vw, 30px);
    color: var(--text);
    letter-spacing: -0.02em;
  }
  .jenjang {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 24px;
  }
  .jenjang li {
    display: flex;
    gap: 10px;
    padding-top: 12px;
    border-top: 3px solid var(--border-strong);
  }
  .jenjang li.selesai {
    border-top-color: var(--success);
  }
  .jenjang li.giliran {
    border-top-color: var(--brand);
  }
  .jenjang__no {
    display: grid;
    place-items: center;
    flex: none;
    width: 24px;
    height: 24px;
    border: 1px solid var(--border-strong);
    border-radius: 50%;
    font-size: 12px;
    font-weight: 700;
  }
  .selesai .jenjang__no {
    color: var(--success);
    border-color: var(--success);
  }
  .giliran .jenjang__no {
    background: var(--brand);
    border-color: var(--brand);
    color: var(--brand-contrast);
  }
  .jenjang__ket {
    display: block;
    font-size: 12px;
    color: var(--text-2);
  }
  .angka {
    text-align: right !important;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .aksi {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    padding: 14px 18px;
    border-top: 1px solid var(--border);
  }
  .peringatan {
    color: var(--warning);
    font-weight: 600;
  }
  @media (max-width: 640px) {
    .jenjang {
      grid-template-columns: 1fr;
    }
  }
</style>

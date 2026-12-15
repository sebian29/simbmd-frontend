<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { config } from '$lib/config'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { Asset, KodefikasiBarang, RkbmdItem, RkbmdJenis, Skpd } from '$lib/types'
  import {
    BENTUK_PEMANFAATAN,
    BENTUK_PEMINDAHTANGANAN,
    galatRkbmd,
    halanganPemeliharaan,
    kebutuhanRiil,
    RKBMD_JENIS,
    type KunciRkbmd,
  } from '$lib/rkbmd'
  import { kibDariKode } from '$lib/reklasifikasi'
  import { formatRupiah } from '$lib/utils/format'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  import PilihAset from './PilihAset.svelte'

  let { onclose, onsaved }: { onclose: () => void; onsaved: () => void } = $props()

  // Peran ini hanya boleh mengusulkan untuk SKPD-nya sendiri.
  const skpdSendiri = ['PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'].includes(auth.user?.role ?? '')
    ? (auth.user?.skpdNama ?? '')
    : ''

  let skpdList = $state<Skpd[]>([])
  let kodeList = $state<KodefikasiBarang[]>([])
  let memuat = $state(true)
  let muatGagal = $state(false)

  let jenis = $state<RkbmdJenis>('PENGADAAN')
  let skpdNama = $state(skpdSendiri)
  let aset = $state<Asset | null>(null)
  let program = $state('')
  let kodeId = $state('')
  let jumlah = $state<number | null>(1)
  let satuan = $state('Unit')
  let maksimum = $state<number | null>(null)
  let optimalisasi = $state<number | null>(0)
  let namaPemeliharaan = $state('')
  let spesifikasi = $state('')
  let peruntukan = $state('')
  let bentuk = $state('')
  let jangka = $state('')
  let alasan = $state('')
  let keterangan = $state('')

  let errors = $state<Partial<Record<KunciRkbmd, string>>>({})
  let galatSimpan = $state('')
  let saving = $state<'DRAFT' | 'DIAJUKAN' | null>(null)

  const skpd = $derived(skpdList.find((s) => s.nama === skpdNama))
  const kode = $derived(kodeList.find((k) => k.id === kodeId))
  const pengadaan = $derived(jenis === 'PENGADAAN')
  const halangan = $derived(jenis === 'PEMELIHARAAN' && aset ? halanganPemeliharaan(aset) : null)
  const riil = $derived(jumlah && maksimum ? kebutuhanRiil(jumlah, maksimum, optimalisasi ?? 0) : null)

  const muat = async () => {
    memuat = true
    muatGagal = false
    try {
      const [skpds, kodefikasi] = await Promise.all([api.master.skpd(), api.kodefikasi.list({ size: 500 })])
      skpdList = skpds
      kodeList = kodefikasi.content.filter((k) => k.aktif && kibDariKode(k.kode))
    } catch {
      muatGagal = true
    } finally {
      memuat = false
    }
  }
  onMount(muat)

  // Luas dipakai sebagai jumlah bila tanah atau bangunan dimanfaatkan.
  const aturJumlah = () => {
    const luas = jenis === 'PEMANFAATAN' ? aset?.luas : undefined
    jumlah = luas ? Math.round(luas) : 1
    satuan = luas ? 'm²' : 'Unit'
  }

  const gantiJenis = () => {
    errors = {}
    bentuk = ''
    aturJumlah()
  }

  const gantiSkpd = () => {
    errors.skpd = undefined
    if (aset && aset.skpdNama !== skpdNama) aset = null
  }

  const pilihAset = (a: Asset) => {
    errors.aset = errors.skpd = undefined
    skpdNama = a.skpdNama
    spesifikasi = a.spesifikasi || [a.merk, a.tipe].filter(Boolean).join(' ')
    aturJumlah()
  }

  const tutup = () => {
    if (!saving) onclose()
  }

  const usulan = (status: 'DRAFT' | 'DIAJUKAN'): Partial<RkbmdItem> => {
    const barang = pengadaan ? null : aset
    const kodeBarang = barang ? (barang.kodeRekening ?? barang.golongan) : (kode?.kode ?? '')
    const lokasi = barang?.alamat || barang?.lokasiNama
    const identitas = { spesifikasi: spesifikasi.trim() || undefined, nibar: barang?.nibar }
    const khusus: Record<RkbmdJenis, Partial<RkbmdItem>> = {
      PENGADAAN: {
        program: program.trim(),
        kebutuhanMaksimum: maksimum ?? undefined,
        jumlahOptimalisasi: optimalisasi ?? undefined,
        kebutuhanRiil: riil ?? undefined,
      },
      PEMELIHARAAN: {
        program: program.trim(),
        statusBarang: barang?.status === 'DIPINJAMKAN' ? 'Pinjam pakai' : 'Digunakan sendiri',
        kondisi: barang?.kondisi,
        namaPemeliharaan: namaPemeliharaan.trim(),
      },
      PEMANFAATAN: { ...identitas, lokasi, peruntukan: peruntukan.trim(), bentuk, jangkaWaktu: jangka.trim() },
      PEMINDAHTANGANAN: { ...identitas, lokasi, nilaiPerolehan: barang?.nilaiPerolehan, bentuk, alasan: alasan.trim() },
      PENGHAPUSAN: { ...identitas, nilaiPerolehan: barang?.nilaiPerolehan, alasan: alasan.trim() },
    }
    return {
      nomor: `RKBMD/${skpd?.singkatan}/${Date.now().toString().slice(-4)}/${config.tahunAnggaran}`,
      tahunAnggaran: config.tahunAnggaran,
      skpdNama: skpd?.nama,
      jenis,
      kodeBarang,
      namaBarang: barang ? (barang.namaRekening ?? barang.jenis) : (kode?.nama ?? ''),
      kib: barang ? barang.kib : kibDariKode(kodeBarang),
      jumlah: jumlah ?? undefined,
      satuan,
      keterangan: keterangan.trim() || undefined,
      asetId: barang?.id,
      asetKodeRegister: barang?.kodeRegister,
      asetNama: barang?.nama,
      ...khusus[jenis],
      status,
      diajukanOleh: auth.user?.nama ?? 'Pengurus Barang',
      diajukanPada: new Date().toISOString(),
    }
  }

  const URUTAN: KunciRkbmd[] = [
    'skpd', 'aset', 'program', 'kode', 'pemeliharaan', 'jumlah', 'maksimum', 'optimalisasi',
    'bentuk', 'jangka', 'peruntukan', 'alasan',
  ]

  // Pesan galat sebuah field hilang begitu field itu diubah.
  const bersihkan = (e: Event) => {
    const kunci = (e.target as HTMLElement).id.replace('rkbm-', '') as KunciRkbmd
    if (errors[kunci]) errors[kunci] = undefined
  }

  const simpan = async (status: 'DRAFT' | 'DIAJUKAN') => {
    if (saving || halangan) return
    galatSimpan = ''
    const data = usulan(status)
    errors = galatRkbmd(data)
    const salah = URUTAN.find((kunci) => errors[kunci])
    if (salah) {
      await tick()
      document.getElementById(salah === 'aset' ? 'rkbm-aset-cari' : `rkbm-${salah}`)?.focus()
      return
    }
    saving = status
    try {
      await api.planning.create(data)
      toast.success(status === 'DRAFT' ? 'Usulan tersimpan sebagai draft.' : 'Usulan RKBMD diajukan.')
      onsaved()
    } catch (err) {
      galatSimpan = (err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan usulan.'
    } finally {
      saving = null
    }
  }
</script>

{#snippet galat(kunci: KunciRkbmd)}
  {#if errors[kunci]}<span class="field__error">{errors[kunci]}</span>{/if}
{/snippet}

<Modal open title="Tambah Usulan RKBMD" subtitle={`Tahun anggaran ${config.tahunAnggaran} · Permendagri 19/2016 jo. 7/2024`} wide onclose={tutup}>
  <form id="rkbm-form" class="form-bagian" onsubmit={(e) => { e.preventDefault(); void simpan('DIAJUKAN') }} novalidate oninput={bersihkan} onchange={bersihkan}>
    {#if muatGagal}
      <div class="note note--danger">
        <Icon name="alert" /><div class="grow">Daftar SKPD dan kode barang gagal dimuat.</div>
        <button type="button" class="btn btn--sm" onclick={muat}>Coba lagi</button>
      </div>
    {/if}

    <section aria-labelledby="rkbm-h-usulan">
      <h3 id="rkbm-h-usulan">Usulan</h3>
      <fieldset class="pilihan-kartu">
        <legend class="field__label">Jenis rencana</legend>
        <div>
          {#each RKBMD_JENIS as j (j.value)}
            <label class:aktif={jenis === j.value}>
              <input type="radio" name="jenis" value={j.value} bind:group={jenis} onchange={gantiJenis} />
              <span><strong>{j.label}</strong><small>{j.ket}</small></span>
            </label>
          {/each}
        </div>
      </fieldset>

      <div class="field">
        <label class="field__label" for="rkbm-skpd">SKPD pengusul <span class="req">*</span></label>
        <select id="rkbm-skpd" class="select" class:select--invalid={errors.skpd} bind:value={skpdNama} onchange={gantiSkpd} disabled={memuat || Boolean(skpdSendiri)}>
          <option value="">{memuat ? 'Memuat…' : 'Pilih SKPD'}</option>
          {#each skpdList as s (s.id)}<option value={s.nama}>{s.kode} {s.nama}</option>{/each}
        </select>
        {#if skpdSendiri}<span class="field__hint">Mengikuti SKPD akun Anda.</span>{/if}
        {@render galat('skpd')}
      </div>
    </section>

    {#if !pengadaan && !memuat}
      <section aria-labelledby="rkbm-h-aset">
        <h3 id="rkbm-h-aset">Barang <span class="req">*</span></h3>
        <PilihAset id="rkbm-aset" bind:aset skpdId={skpd?.id} error={errors.aset} onpilih={pilihAset} />
        {#if halangan}
          <div class="note note--warning" role="status"><Icon name="alert" /><div class="grow">{halangan}</div></div>
        {:else if aset}
          <p class="text-sm text-muted">
            {aset.kodeRekening ?? aset.golongan} {aset.namaRekening ?? aset.jenis}
            {#if jenis === 'PEMINDAHTANGANAN' || jenis === 'PENGHAPUSAN'} · nilai perolehan {formatRupiah(aset.nilaiPerolehan)}{/if}
          </p>
        {/if}
      </section>
    {/if}

    {#if !halangan}
      <section aria-labelledby="rkbm-h-rencana">
        <h3 id="rkbm-h-rencana">Rencana kebutuhan</h3>
        <div class="form-grid">
          {#if pengadaan || jenis === 'PEMELIHARAAN'}
            <label class="field span-2">
              <span class="field__label">Program, kegiatan, atau output <span class="req">*</span></span>
              <input id="rkbm-program" class="input" class:input--invalid={errors.program} bind:value={program} />
              <span class="field__hint">Sesuai Rencana Kerja SKPD.</span>
              {@render galat('program')}
            </label>
          {/if}

          {#if pengadaan}
            <label class="field span-2">
              <span class="field__label">Kode dan nama barang <span class="req">*</span></span>
              <select id="rkbm-kode" class="select" class:select--invalid={errors.kode} bind:value={kodeId} disabled={memuat}>
                <option value="">Pilih kode barang</option>
                {#each kodeList as k (k.id)}<option value={k.id}>{k.kode} {k.nama}</option>{/each}
              </select>
              {@render galat('kode')}
            </label>
          {/if}

          {#if jenis === 'PEMELIHARAAN'}
            <label class="field span-2">
              <span class="field__label">Pemeliharaan yang diusulkan <span class="req">*</span></span>
              <input id="rkbm-pemeliharaan" class="input" class:input--invalid={errors.pemeliharaan} placeholder="mis. Servis berkala dan ganti oli" bind:value={namaPemeliharaan} />
              {@render galat('pemeliharaan')}
            </label>
          {/if}

          <label class="field">
            <span class="field__label">
              {pengadaan ? 'Jumlah diusulkan' : jenis === 'PEMANFAATAN' ? 'Jumlah atau luas' : 'Jumlah barang'} <span class="req">*</span>
            </span>
            <input id="rkbm-jumlah" type="number" min="1" step="1" inputmode="numeric" class="input" class:input--invalid={errors.jumlah} bind:value={jumlah} />
            {@render galat('jumlah')}
          </label>
          <label class="field">
            <span class="field__label">Satuan</span>
            <select class="select" bind:value={satuan}>
              <option>Unit</option><option>Buah</option><option>Set</option><option>Paket</option><option>m²</option><option>m</option>
            </select>
          </label>

          {#if pengadaan}
            <label class="field">
              <span class="field__label">Standar kebutuhan maksimum <span class="req">*</span></span>
              <input id="rkbm-maksimum" type="number" min="1" step="1" inputmode="numeric" class="input" class:input--invalid={errors.maksimum} bind:value={maksimum} />
              {@render galat('maksimum')}
            </label>
            <label class="field">
              <span class="field__label">Barang yang dapat dioptimalkan <span class="req">*</span></span>
              <input id="rkbm-optimalisasi" type="number" min="0" step="1" inputmode="numeric" class="input" class:input--invalid={errors.optimalisasi} bind:value={optimalisasi} />
              {@render galat('optimalisasi')}
            </label>
            <p class="span-2 text-sm">
              Kebutuhan riil: <strong>{riil === null ? '-' : `${riil} ${satuan}`}</strong>.
              <span class="text-muted">Jumlah diusulkan, paling banyak standar maksimum dikurangi barang yang dapat dioptimalkan.</span>
            </p>
          {/if}

          {#if jenis === 'PEMANFAATAN' || jenis === 'PEMINDAHTANGANAN'}
            <label class="field" class:span-2={jenis === 'PEMINDAHTANGANAN'}>
              <span class="field__label">Bentuk {jenis === 'PEMANFAATAN' ? 'pemanfaatan' : 'pemindahtanganan'} <span class="req">*</span></span>
              <select id="rkbm-bentuk" class="select" class:select--invalid={errors.bentuk} bind:value={bentuk}>
                <option value="">Pilih bentuk</option>
                {#each jenis === 'PEMANFAATAN' ? BENTUK_PEMANFAATAN : BENTUK_PEMINDAHTANGANAN as b (b)}<option>{b}</option>{/each}
              </select>
              {@render galat('bentuk')}
            </label>
          {/if}

          {#if jenis === 'PEMANFAATAN'}
            <label class="field">
              <span class="field__label">Jangka waktu <span class="req">*</span></span>
              <input id="rkbm-jangka" class="input" class:input--invalid={errors.jangka} placeholder="mis. 3 tahun" bind:value={jangka} />
              {@render galat('jangka')}
            </label>
            <label class="field span-2">
              <span class="field__label">Peruntukan <span class="req">*</span></span>
              <input id="rkbm-peruntukan" class="input" class:input--invalid={errors.peruntukan} placeholder="mis. Kantin pegawai" bind:value={peruntukan} />
              {@render galat('peruntukan')}
            </label>
          {/if}

          {#if jenis === 'PEMANFAATAN' || jenis === 'PEMINDAHTANGANAN' || jenis === 'PENGHAPUSAN'}
            <label class="field span-2">
              <span class="field__label">Spesifikasi</span>
              <input class="input" bind:value={spesifikasi} />
            </label>
          {/if}

          {#if jenis === 'PEMINDAHTANGANAN' || jenis === 'PENGHAPUSAN'}
            <label class="field span-2">
              <span class="field__label">Alasan rencana <span class="req">*</span></span>
              <textarea id="rkbm-alasan" class="textarea" class:textarea--invalid={errors.alasan} rows="2" bind:value={alasan}></textarea>
              {@render galat('alasan')}
            </label>
          {/if}

          <label class="field span-2">
            <span class="field__label">Keterangan</span>
            <textarea class="textarea" rows="2" bind:value={keterangan}></textarea>
          </label>
        </div>
      </section>
    {/if}

    {#if galatSimpan}
      <div class="note note--danger" role="alert"><Icon name="alert" /><span>{galatSimpan}</span></div>
    {/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={tutup} disabled={saving !== null}>Batal</button>
    <button class="btn" type="button" onclick={() => simpan('DRAFT')} disabled={saving !== null || memuat || Boolean(halangan)}>
      {saving === 'DRAFT' ? 'Menyimpan…' : 'Simpan draft'}
    </button>
    <button class="btn btn--primary" type="submit" form="rkbm-form" disabled={saving !== null || memuat || Boolean(halangan)}>
      <Icon name="check" size={15} /> {saving === 'DIAJUKAN' ? 'Mengajukan…' : 'Ajukan usulan'}
    </button>
  {/snippet}
</Modal>

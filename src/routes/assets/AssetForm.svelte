<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { router } from '$lib/router.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type {
    Asset,
    AssetDocument,
    AssetStatus,
    CaraPerolehan,
    FundingSource,
    KibCode,
    Komptabilitas,
    KomptabilitasConfig,
    Kondisi,
    KodefikasiBarang,
    Location,
    NilaiKomponen,
    Skpd,
  } from '$lib/types'
  import {
    KIB_REF,
    KONDISI_LABEL,
    STATUS_LABEL,
    CARA_PEROLEHAN_LABEL,
    KOMPTABILITAS_LABEL,
    KODEFIKASI_LEVEL_LABEL,
    KODEFIKASI_LEVEL_ORDER,
    NILAI_KOMPONEN_KEYS,
    NILAI_KOMPONEN_LABEL,
    KIB_MASSAL,
    MAKS_JUMLAH_ASET,
  } from '$lib/types'
  import { formatRupiah } from '$lib/utils/format'
  import { umurDariKodefikasi } from '$lib/umur-ekonomis'
  import type { AturanUmurEkonomis } from '$lib/types'
  import {
    KOMPONEN_NOL,
    DEFAULT_KOMPTABILITAS_CONFIG,
    hitungNilaiPerolehan,
    klasifikasiKomptabilitas,
  } from '$lib/utils/komptabilitas'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import DokumenAset from '$lib/components/DokumenAset.svelte'
  import ComboBox from '$lib/components/ComboBox.svelte'
  import LocationPicker from '$lib/components/LocationPicker.svelte'
  import CurrencyInput from '$lib/components/CurrencyInput.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import { uraiRegister } from '$lib/kode-register'
  import { berpagu, pilihanSumberDana } from '$lib/sumber-dana'
  import { KUNCI_RINCIAN, RINCIAN_KIB, type KunciRincian } from '$lib/aset-field'
  let { id }: { id?: string } = $props()
  const isEdit = $derived(Boolean(id))

  interface FormState {
    nama: string
    kodeRegister: string
    nibar: string
    kodeLabel: string
    kib: KibCode
    golongan: string
    jenis: string
    skpdId: string
    skpdNama: string
    unitKerja: string
    lokasiId: string
    lokasiNama: string
    ruangan: string
    alamat: string
    latitude: string | number
    longitude: string | number
    tanggalPerolehan: string
    tanggalDokumen: string
    komponen: NilaiKomponen
    komptabilitas: Komptabilitas
    umurEkonomis: number
    kondisi: Kondisi
    status: AssetStatus
    caraPerolehan: CaraPerolehan
    sumberDana: string
    nomorDokumen: string
    pengurusBarang: string
    penanggungJawab: string
    spesifikasi: string
    luas: number
    /** Referensi kodefikasi barang (Permendagri 108/2016). */
    kodefikasiId: string
    kodeRekening: string
    namaRekening: string
    /** Field teknis sesuai golongan KIB (Permendagri 47/2021). */
    merk: string
    tipe: string
    platNo: string
    noRangka: string
    noMesin: string
    warnaTnkb: string
    tahunPembuatan: number
    cc: number
    bertingkat: boolean
    beton: boolean
    statusTanah: string
    jumlahLantai: number
    /** KIB D: Jalan, Jaringan, dan Irigasi. */
    panjangJalan: number
    lebarJalan: number
    jenisJalan: string
    statusJalan: string
    /** KIB E: Aset Tetap Lainnya. */
    warna: string
    ukuran: string
    bahan: string
    /** KIB F: Konstruksi Dalam Pengerjaan. */
    nilaiKontrak: number
    pelaksanaKontrak: string
    lokasiProyek: string
    targetSelesai: string
    persentaseKemajuan: number
    noSertifikat: string
    tanggalSertifikat: string
    penggunaanTanah: string
    nomorPabrik: string
    nomorBpkb: string
    konstruksi: string
    judul: string
    pencipta: string
  }

  const today = new Date().toISOString().slice(0, 10)

  let form = $state<FormState>({
    nama: '',
    kodeRegister: '',
    nibar: '',
    kodeLabel: '',
    kib: 'B',
    golongan: '',
    jenis: '',
    skpdId: '',
    skpdNama: '',
    unitKerja: '',
    lokasiId: '',
    lokasiNama: '',
    ruangan: '',
    alamat: '',
    latitude: '',
    longitude: '',
    tanggalPerolehan: today,
    tanggalDokumen: today,
    komponen: { ...KOMPONEN_NOL },
    komptabilitas: 'INTRAKOMPTABEL',
    umurEkonomis: 5,
    kondisi: 'BAIK',
    status: 'AKTIF',
    caraPerolehan: 'APBD',
    sumberDana: '',
    nomorDokumen: '',
    pengurusBarang: '',
    penanggungJawab: '',
    spesifikasi: '',
    luas: 0,
    kodefikasiId: '',
    kodeRekening: '',
    namaRekening: '',
    merk: '',
    tipe: '',
    platNo: '',
    noRangka: '',
    noMesin: '',
    warnaTnkb: '',
    tahunPembuatan: 0,
    cc: 0,
    bertingkat: false,
    beton: false,
    statusTanah: '',
    jumlahLantai: 0,
    panjangJalan: 0,
    lebarJalan: 0,
    jenisJalan: '',
    statusJalan: '',
    warna: '',
    ukuran: '',
    bahan: '',
    nilaiKontrak: 0,
    pelaksanaKontrak: '',
    lokasiProyek: '',
    targetSelesai: '',
    persentaseKemajuan: 0,
    noSertifikat: '',
    tanggalSertifikat: '',
    penggunaanTanah: '',
    nomorPabrik: '',
    nomorBpkb: '',
    konstruksi: '',
    judul: '',
    pencipta: '',
  })

  let errors = $state<Record<string, string>>({})
  let skpdList = $state<Skpd[]>([])
  let sumberDanaList = $state<FundingSource[]>([])
  let locationList = $state<Location[]>([])
  let kodefikasiList = $state<KodefikasiBarang[]>([])
  let aturanUmur = $state<AturanUmurEkonomis | null>(null)
  const umurDariAturan = $derived(
    aturanUmur
      ? umurDariKodefikasi(form.kodefikasiId, kodefikasiList, aturanUmur.level, aturanUmur.nilai, KODEFIKASI_LEVEL_ORDER)
      : null,
  )
  // Aset baru langsung memakai umur dari aturan; pada aset lama umurnya sudah termasuk tambahan pemeliharaan.
  $effect(() => {
    if (!isEdit && umurDariAturan !== null) form.umurEkonomis = umurDariAturan
  })
  let komptabilitasConfig = $state<KomptabilitasConfig>(DEFAULT_KOMPTABILITAS_CONFIG)
  let foto = $state<AssetDocument[]>([])
  let dokumenLain = $state<AssetDocument[]>([])
  let uploadingFoto = $state(false)
  let loading = $state(true)
  let saving = $state(false)
  let loadError = $state('')
  let komptabilitasManual = $state(false)

  const MAX_FOTO = 6
  const MAX_FOTO_BYTES = 2 * 1024 * 1024

  const lokasiTersedia = $derived(
    locationList.filter((loc) => !form.skpdNama || loc.skpdNama === form.skpdNama),
  )

  /* ── Input massal (KIB B, E, G) ─────────────────────── */
  let jumlah = $state(1)
  let konfirmasiOpen = $state(false)
  const bisaMassal = $derived(!isEdit && KIB_MASSAL.includes(form.kib))
  const jumlahUnit = $derived(bisaMassal ? Number(jumlah) || 0 : 1)
  const identitasUnik = $derived(
    [
      form.platNo && 'plat nomor',
      form.noRangka && 'nomor rangka',
      form.noMesin && 'nomor mesin',
    ].filter(Boolean) as string[],
  )

  /* ── Sumber dana mengikuti cara perolehan ───────────── */
  const opsiSumber = $derived(pilihanSumberDana(sumberDanaList, form.caraPerolehan))
  // Aset lama bisa memakai nama yang tidak ada di master; nilainya tetap ditampilkan agar tidak hilang.
  let sumberAsli = $state('')
  const sumberDiLuarMaster = $derived(Boolean(form.sumberDana) && !opsiSumber.includes(form.sumberDana))
  $effect(() => {
    if (loading) return
    if (sumberDiLuarMaster && form.sumberDana === sumberAsli) return
    if (!opsiSumber.includes(form.sumberDana)) form.sumberDana = opsiSumber.length === 1 ? opsiSumber[0] : ''
  })

  /* ── Pratinjau kode register ────────────────────────── */
  const uraian = $derived(uraiRegister(form.kodeRegister))
  $effect(() => {
    if (isEdit || loading) return
    const query = {
      skpdId: form.skpdId,
      lokasiId: form.lokasiId,
      kodefikasiId: form.kodefikasiId,
      komptabilitas: form.komptabilitas,
      tanggalPerolehan: form.tanggalPerolehan,
    }
    let usang = false
    api.assets.nextRegister(query)
      .then((r) => { if (!usang) form.kodeRegister = r.kodeRegister })
      .catch(() => { if (!usang) form.kodeRegister = '' })
    return () => { usang = true }
  })

  /** Nomor register terakhir bila beberapa unit dibuat berurutan. */
  const registerAkhir = $derived.by(() => {
    const cocok = form.kodeRegister.match(/^(.*\/)(\d+)$/)
    if (!cocok || jumlahUnit < 2) return ''
    return cocok[1] + String(Number(cocok[2]) + jumlahUnit - 1).padStart(cocok[2].length, '0')
  })

  /* ── Navigasi bagian formulir ───────────────────────── */
  const BAGIAN = [
    { id: 'bagian-identitas', label: 'Identitas', fields: ['kib', 'kodeRekening', 'nama', 'jumlah'] },
    { id: 'bagian-rincian', label: 'Rincian teknis', fields: ['persentaseKemajuan', 'tahunPembuatan'] },
    { id: 'bagian-lokasi', label: 'Lokasi', fields: ['skpdId', 'lokasiId', 'latitude', 'longitude'] },
    { id: 'bagian-nilai', label: 'Perolehan dan nilai', fields: ['tanggalPerolehan', 'tanggalDokumen', 'nilaiPerolehan', 'umurEkonomis', 'sumberDana'] },
    { id: 'bagian-foto', label: 'Foto', fields: [] },
    { id: 'bagian-dokumen', label: 'Dokumen', fields: [] },
  ]
  const jumlahGalat = (fields: string[]) => fields.filter((key) => errors[key]).length

  const keBagian = (bagianId: string) => {
    const node = document.getElementById(bagianId)
    node?.scrollIntoView({ block: 'start' })
    node?.focus({ preventScroll: true })
  }

  const fokusGalatPertama = async () => {
    await tick()
    const node = document.querySelector<HTMLElement>('.field__error')?.closest<HTMLElement>('.field, .nilai-panel')
    node?.scrollIntoView({ block: 'center' })
    node?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button')?.focus({ preventScroll: true })
  }

  const KIB_UMUR: Record<KibCode, number> = { A: 0, B: 5, C: 30, D: 15, E: 5, F: 40, G: 5 }

  const nilaiTotal = $derived(hitungNilaiPerolehan(form.komponen))

  const komptabilitasSaran = $derived(
    klasifikasiKomptabilitas(form.kib, nilaiTotal, komptabilitasConfig),
  )

  const aturanKib = $derived(komptabilitasConfig.aturan[form.kib] ?? 'OTOMATIS')

  // Selama pengguna belum memilih manual, flag mengikuti hasil klasifikasi.
  $effect(() => {
    if (!komptabilitasManual) form.komptabilitas = komptabilitasSaran
  })

  const onKomptabilitasChange = (value: string) => {
    form.komptabilitas = value as Komptabilitas
    komptabilitasManual = value !== komptabilitasSaran
  }

  const resetKomptabilitasManual = () => {
    komptabilitasManual = false
    form.komptabilitas = komptabilitasSaran
  }

  const formatBytes = (bytes?: number): string => {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca berkas.'))
      reader.readAsDataURL(file)
    })

  const onFotoChange = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return

    const sisa = MAX_FOTO - foto.length
    if (sisa <= 0) {
      toast.error(`Maksimal ${MAX_FOTO} foto per aset.`)
      return
    }

    uploadingFoto = true
    const diterima: AssetDocument[] = []
    for (const file of files.slice(0, sisa)) {
      if (!file.type.startsWith('image/')) {
        toast.error(`${file.name} bukan berkas gambar.`)
        continue
      }
      if (file.size > MAX_FOTO_BYTES) {
        toast.error(`${file.name} melebihi 2 MB.`)
        continue
      }
      try {
        const url = await readFileAsDataUrl(file)
        diterima.push({
          id: `foto-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          nama: file.name,
          jenis: 'FOTO',
          url,
          ukuran: file.size,
          diunggahPada: new Date().toISOString(),
        })
      } catch {
        toast.error(`Gagal membaca ${file.name}.`)
      }
    }
    if (diterima.length) foto = [...foto, ...diterima]
    if (files.length > sisa) toast.info(`Hanya ${sisa} foto tambahan yang dimuat.`)
    uploadingFoto = false
  }

  const hapusFoto = (fotoId: string) => {
    foto = foto.filter((item) => item.id !== fotoId)
  }

  const jadikanFotoUtama = (fotoId: string) => {
    const index = foto.findIndex((item) => item.id === fotoId)
    if (index <= 0) return
    const salinan = [...foto]
    const [utama] = salinan.splice(index, 1)
    foto = [utama, ...salinan]
  }

  const applyAsset = (asset: Asset) => {
    const komponen = asset.komponenNilai
      ? { ...KOMPONEN_NOL, ...asset.komponenNilai }
      : { ...KOMPONEN_NOL, hargaBeli: asset.nilaiPerolehan }
    const fotoTersimpan = (asset.dokumen ?? []).filter((doc) => doc.jenis === 'FOTO' && doc.url)
    form = {
      nama: asset.nama,
      kodeRegister: asset.kodeRegister,
      nibar: asset.nibar ?? '',
      kodeLabel: asset.kodeLabel ?? '',
      kib: asset.kib,
      golongan: asset.golongan,
      jenis: asset.jenis,
      skpdId: asset.skpdId,
      skpdNama: asset.skpdNama,
      unitKerja: asset.unitKerja,
      lokasiId: asset.lokasiId,
      lokasiNama: asset.lokasiNama,
      ruangan: asset.ruangan ?? '',
      alamat: asset.alamat ?? '',
      latitude: asset.koordinat?.lat ?? '',
      longitude: asset.koordinat?.lng ?? '',
      tanggalPerolehan: asset.tanggalPerolehan.slice(0, 10),
      tanggalDokumen: (asset.tanggalDokumen ?? asset.tanggalPerolehan).slice(0, 10),
      komponen,
      komptabilitas: asset.komptabilitas ?? klasifikasiKomptabilitas(asset.kib, asset.nilaiPerolehan),
      umurEkonomis: asset.umurEkonomis,
      kondisi: asset.kondisi,
      status: asset.status,
      caraPerolehan: asset.caraPerolehan,
      sumberDana: asset.sumberDana,
      nomorDokumen: asset.nomorDokumen ?? '',
      pengurusBarang: asset.pengurusBarang ?? '',
      penanggungJawab: asset.penanggungJawab ?? '',
      spesifikasi: asset.spesifikasi ?? '',
      luas: asset.luas ?? 0,
      kodefikasiId: asset.kodefikasiId ?? '',
      kodeRekening: asset.kodeRekening ?? '',
      namaRekening: asset.namaRekening ?? '',
      merk: asset.merk ?? '',
      tipe: asset.tipe ?? '',
      platNo: asset.platNo ?? '',
      noRangka: asset.noRangka ?? '',
      noMesin: asset.noMesin ?? '',
      warnaTnkb: asset.warnaTnkb ?? '',
      tahunPembuatan: asset.tahunPembuatan ?? 0,
      cc: asset.cc ?? 0,
      bertingkat: asset.bertingkat ?? false,
      beton: asset.beton ?? false,
      statusTanah: asset.statusTanah ?? '',
      jumlahLantai: asset.jumlahLantai ?? 0,
      panjangJalan: asset.panjangJalan ?? 0,
      lebarJalan: asset.lebarJalan ?? 0,
      jenisJalan: asset.jenisJalan ?? '',
      statusJalan: asset.statusJalan ?? '',
      warna: asset.warna ?? '',
      ukuran: asset.ukuran ?? '',
      bahan: asset.bahan ?? '',
      nilaiKontrak: asset.nilaiKontrak ?? 0,
      pelaksanaKontrak: asset.pelaksanaKontrak ?? '',
      lokasiProyek: asset.lokasiProyek ?? '',
      targetSelesai: asset.targetSelesai ?? '',
      persentaseKemajuan: asset.persentaseKemajuan ?? 0,
      noSertifikat: asset.noSertifikat ?? '',
      tanggalSertifikat: asset.tanggalSertifikat ?? '',
      penggunaanTanah: asset.penggunaanTanah ?? '',
      nomorPabrik: asset.nomorPabrik ?? '',
      nomorBpkb: asset.nomorBpkb ?? '',
      konstruksi: asset.konstruksi ?? '',
      judul: asset.judul ?? '',
      pencipta: asset.pencipta ?? '',
    }
    komptabilitasManual = asset.komptabilitas
      ? asset.komptabilitas !== klasifikasiKomptabilitas(asset.kib, asset.nilaiPerolehan, komptabilitasConfig)
      : false
    foto = fotoTersimpan
    dokumenLain = (asset.dokumen ?? []).filter((doc) => doc.jenis !== 'FOTO')
  }

  onMount(async () => {
    try {
      const [skpds, locations, config, sumber, kodefikasi, aturan] = await Promise.all([
        api.master.skpd(),
        api.master.locations(),
        api.master.komptabilitas(),
        api.master.fundingSources(),
        api.kodefikasi.list({ size: 500 }),
        // Tanpa aturan, umur tetap bisa diisi manual seperti sebelumnya.
        api.master.umurEkonomis().catch(() => null),
      ])
      aturanUmur = aturan
      skpdList = skpds
      locationList = locations
      komptabilitasConfig = config
      kodefikasiList = kodefikasi.content
      sumberDanaList = sumber

      if (isEdit && id) {
        const asset = await api.assets.get(id)
        applyAsset(asset)
        sumberAsli = asset.sumberDana
        ruanganAwal = asset.ruangan ?? ''
        kodeAwal = asset.kodeRekening ?? ''
      } else if (skpds.length) {
        const first = skpds[0]
        form.skpdId = first.id
        form.skpdNama = first.nama
        form.pengurusBarang = first.pengurusBarang
        const loc = locations.find((l) => l.skpdNama === first.nama)
        if (loc) {
          form.lokasiId = loc.id
          form.lokasiNama = loc.nama
          form.alamat = loc.alamat
        }
      }
    } catch (err) {
      loadError = (err as { messageForUser?: string; message?: string }).messageForUser
        ?? 'Gagal memuat data referensi.'
    } finally {
      loading = false
    }
  })

  const onSkpdChange = (value: string) => {
    const skpd = skpdList.find((s) => s.id === value)
    form.skpdId = value
    form.skpdNama = skpd?.nama ?? ''
    form.pengurusBarang = skpd?.pengurusBarang ?? form.pengurusBarang
    const loc = locationList.find((l) => l.skpdNama === skpd?.nama)
    form.lokasiId = loc?.id ?? ''
    form.lokasiNama = loc?.nama ?? ''
    form.alamat = loc?.alamat ?? ''
  }

  const onLokasiChange = (value: string) => {
    const loc = locationList.find((l) => l.id === value)
    form.lokasiId = value
    form.lokasiNama = loc?.nama ?? ''
    form.alamat = loc?.alamat ?? form.alamat
  }

  const onKibChange = (value: KibCode) => {
    form.kib = value
    if (!KIB_MASSAL.includes(value)) jumlah = 1
    delete errors.jumlah
    form.umurEkonomis = KIB_UMUR[value]
    // Saat golongan KIB berubah, reset kode rekening dan field teknis KIB agar user pilih ulang sesuai golongan baru.
    form.kodefikasiId = ''
    form.kodeRekening = ''
    form.namaRekening = ''
    form.golongan = ''
    form.jenis = ''
    const isian = form as unknown as Record<string, unknown>
    for (const key of KUNCI_RINCIAN) {
      isian[key] = typeof isian[key] === 'number' ? 0 : typeof isian[key] === 'boolean' ? false : ''
    }
    delete errors.kodeRekening
  }

  /** Kode prefix rekening per golongan KIB (Permendagri 108/2016). */
  const KIB_REKENING_PREFIX: Record<KibCode, string> = {
    A: '1.3.1',
    B: '1.3.2',
    C: '1.3.3',
    D: '1.3.4',
    E: '1.3.5',
    F: '1.3.6',
    G: '1.5.3',
  }

  /* Aset lama tanpa kode rekening masih boleh diisi sekali. */
  let kodeAwal = $state('')
  const kodeTerkunci = $derived(isEdit && Boolean(kodeAwal))
  // Ruangan yang masih kosong boleh diisi lewat form; selebihnya lewat mutasi.
  let ruanganAwal = $state('')

  const kodefikasiFilteredByKib = $derived(
    kodefikasiList.filter((kfb) => kfb.kode.startsWith(KIB_REKENING_PREFIX[form.kib]) || kfb.id === form.kodefikasiId),
  )

  const filteredKodefikasi = $derived(kodefikasiFilteredByKib)

  const kodefikasiGroups = $derived(
    KODEFIKASI_LEVEL_ORDER.map((level) => ({
      label: KODEFIKASI_LEVEL_LABEL[level],
      options: filteredKodefikasi
        .filter((kfb) => kfb.level === level)
        .map((kfb) => ({
          value: kfb.id,
          label: `${kfb.kode} ${kfb.nama}`,
        })),
    })).filter((g) => g.options.length > 0),
  )

  const handleLocationSelect = (loc: { lat: number; lng: number; address: string; source: 'search' | 'manual' | 'gps' }) => {
    form.latitude = Number(loc.lat.toFixed(6))
    form.longitude = Number(loc.lng.toFixed(6))
    delete errors.latitude
    delete errors.longitude
    if (loc.address) {
      form.alamat = loc.address
    }
    if (loc.source === 'search') {
      toast.info('Koordinat dan alamat berhasil dipilih dari hasil pencarian.')
    } else if (loc.source === 'manual') {
      toast.info('Koordinat dan alamat diperbarui dari titik peta yang Anda tentukan.')
    }
  }

  const handleClearLocation = () => {
    form.latitude = ''
    form.longitude = ''
    delete errors.latitude
    delete errors.longitude
  }

  const onManualCoordInput = () => {
    if (form.latitude !== '' && form.latitude !== null && form.latitude !== undefined) {
      const lat = Number(form.latitude)
      if (isNaN(lat) || lat < -90 || lat > 90) {
        errors.latitude = 'Nilai latitude harus antara -90 dan 90.'
      } else {
        delete errors.latitude
      }
    } else {
      delete errors.latitude
    }

    if (form.longitude !== '' && form.longitude !== null && form.longitude !== undefined) {
      const lng = Number(form.longitude)
      if (isNaN(lng) || lng < -180 || lng > 180) {
        errors.longitude = 'Nilai longitude harus antara -180 dan 180.'
      } else {
        delete errors.longitude
      }
    } else {
      delete errors.longitude
    }
  }

  const validate = (): boolean => {
    const next: Record<string, string> = {}
    if (!form.nama.trim()) next.nama = 'Nama aset wajib diisi.'
    if (bisaMassal && (!Number.isInteger(Number(jumlah)) || Number(jumlah) < 1 || Number(jumlah) > MAKS_JUMLAH_ASET)) {
      next.jumlah = `Isi bilangan bulat 1 sampai ${MAKS_JUMLAH_ASET}.`
    }
    if (!form.kib) next.kib = 'Golongan KIB wajib dipilih.'
    if (!form.kodefikasiId) next.kodeRekening = 'Kode rekening wajib dipilih dari master kodefikasi.'
    if (!form.sumberDana) next.sumberDana = 'Sumber dana wajib dipilih.'
    if (!form.skpdId) next.skpdId = 'SKPD pengguna wajib dipilih.'
    if (!form.lokasiId) next.lokasiId = 'Lokasi wajib dipilih.'
    if (!form.tanggalPerolehan) next.tanggalPerolehan = 'Tanggal perolehan wajib diisi.'
    if (!form.tanggalDokumen) next.tanggalDokumen = 'Tanggal dokumen (BAST) wajib diisi.'
    if (nilaiTotal <= 0) {
      next.nilaiPerolehan = 'Isi minimal satu komponen biaya lebih dari nol.'
    }
    if (Number(form.umurEkonomis) < 0) next.umurEkonomis = 'Umur ekonomis tidak boleh negatif.'
    if (form.tanggalPerolehan > today) next.tanggalPerolehan = 'Tanggal perolehan tidak boleh melewati hari ini.'
    if (form.tanggalDokumen > today) next.tanggalDokumen = 'Tanggal dokumen tidak boleh melewati hari ini.'
    if (form.kib === 'F' && (form.persentaseKemajuan < 0 || form.persentaseKemajuan > 100)) {
      next.persentaseKemajuan = 'Isi 0 sampai 100.'
    }
    if (form.kib === 'B' && form.tahunPembuatan && (form.tahunPembuatan < 1900 || form.tahunPembuatan > Number(today.slice(0, 4)))) {
      next.tahunPembuatan = `Isi tahun 1900 sampai ${today.slice(0, 4)}.`
    }

    if (form.latitude !== '' && form.latitude !== null && form.latitude !== undefined) {
      const lat = Number(form.latitude)
      if (isNaN(lat) || lat < -90 || lat > 90) {
        next.latitude = 'Nilai latitude harus antara -90 dan 90.'
      }
    }
    if (form.longitude !== '' && form.longitude !== null && form.longitude !== undefined) {
      const lng = Number(form.longitude)
      if (isNaN(lng) || lng < -180 || lng > 180) {
        next.longitude = 'Nilai longitude harus antara -180 dan 180.'
      }
    }

    errors = next
    return Object.keys(next).length === 0
  }

  const setRincian = (key: KunciRincian, nilai: string | number | boolean) => {
    ;(form as unknown as Record<string, unknown>)[key] = nilai
    delete errors[key]
  }

  // Pesan galat sebuah isian hilang begitu isian itu diubah.
  const KUNCI_DARI_ID: Record<string, string> = { sumber: 'sumberDana', skpd: 'skpdId', lokasi: 'lokasiId', tanggal: 'tanggalPerolehan', umur: 'umurEkonomis' }
  const bersihkan = (event: Event) => {
    const { id } = event.target as HTMLElement
    const kunci = id.startsWith('komponen-') ? 'nilaiPerolehan' : (KUNCI_DARI_ID[id] ?? id)
    if (kunci !== 'latitude' && kunci !== 'longitude') delete errors[kunci]
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault()
    if (!validate()) {
      toast.error('Beberapa isian belum lengkap. Periksa kembali formulir.')
      fokusGalatPertama()
      return
    }
    if (jumlahUnit > 1) konfirmasiOpen = true
    else simpan()
  }

  const simpan = async () => {
    if (saving) return
    saving = true
    try {
      const latVal = form.latitude !== '' && form.latitude !== null && form.latitude !== undefined ? Number(form.latitude) : null
      const lngVal = form.longitude !== '' && form.longitude !== null && form.longitude !== undefined ? Number(form.longitude) : null
      const hasCoord = latVal !== null && lngVal !== null && Number.isFinite(latVal) && Number.isFinite(lngVal)

      const payload: Partial<Asset> = {
        ...form,
        koordinat: hasCoord ? { lat: latVal, lng: lngVal } : undefined,
        tanggalPerolehan: new Date(`${form.tanggalPerolehan}T00:00:00`).toISOString(),
        tanggalDokumen: new Date(`${form.tanggalDokumen}T00:00:00`).toISOString(),
        komponenNilai: { ...form.komponen },
        komptabilitas: form.komptabilitas,
        nilaiPerolehan: nilaiTotal,
        umurEkonomis: Number(form.umurEkonomis),
        luas: form.luas ? Number(form.luas) : undefined,
        kodefikasiId: form.kodefikasiId || undefined,
        kodeRekening: form.kodeRekening || undefined,
        namaRekening: form.namaRekening || undefined,
        dokumen: [...foto, ...dokumenLain],
        fotoUrl: foto[0]?.url,
      }
      // Kode register dan NIBAR ditetapkan server.
      delete (payload as Record<string, unknown>).kodeRegister
      delete (payload as Record<string, unknown>).nibar
      delete (payload as Record<string, unknown>).kodeLabel
      delete (payload as Record<string, unknown>).latitude
      delete (payload as Record<string, unknown>).longitude
      delete (payload as Record<string, unknown>).komponen

      if (jumlahUnit > 1) {
        const hasil = await api.assets.createBatch(payload, jumlahUnit)
        const nomor = hasil.items.map((item) => item.kodeRegister)
        toast.success(`${hasil.jumlah} aset dibuat, register ${nomor[0]} sampai ${nomor[nomor.length - 1]}.`)
        router.navigate('/aset', { query: { q: form.nama.trim() }, replace: true })
        return
      }

      const result = isEdit && id
        ? await api.assets.update(id, payload)
        : await api.assets.create(payload)

      toast.success(
        isEdit ? 'Perubahan data aset berhasil disimpan.' : 'Aset baru berhasil ditambahkan.',
      )
      router.navigate(`/aset/${result.id}`, { replace: true })
    } catch (err) {
      const apiErr = err as { fieldErrors?: Record<string, string>; messageForUser?: string }
      if (apiErr.fieldErrors) errors = apiErr.fieldErrors
      toast.error(apiErr.messageForUser ?? 'Gagal menyimpan data aset.')
      fokusGalatPertama()
    } finally {
      saving = false
      konfirmasiOpen = false
    }
  }
</script>

<PageHeader
  title={isEdit ? 'Ubah Data Aset' : 'Tambah Aset Baru'}
  subtitle={isEdit ? 'Perbarui identitas, nilai, dan status aset' : 'Daftarkan Barang Milik Daerah ke dalam sistem'}
  icon={isEdit ? 'edit' : 'plus'}
  breadcrumbs={[
    { label: 'Beranda', href: '#/' },
    { label: 'Data Aset', href: '#/aset' },
    { label: isEdit ? 'Ubah' : 'Tambah' },
  ]}
>
  <a class="btn btn--ghost btn--sm" href={isEdit && id ? `#/aset/${id}` : '#/aset'}>
    <Icon name="arrowLeft" size={15} /> Kembali
  </a>
</PageHeader>

{#if loadError}
  <div class="note note--danger mb-16">
    <Icon name="alert" />
    <div class="grow">{loadError}</div>
    <button class="btn btn--sm" onclick={() => location.reload()}>Muat ulang</button>
  </div>
{/if}

{#if loading}
  <div class="card card__body">
    <div class="skeleton" style="height:18px;width:30%"></div>
    <div class="skeleton mt-16" style="height:38px"></div>
    <div class="skeleton mt-16" style="height:38px"></div>
    <div class="skeleton mt-16" style="height:38px"></div>
  </div>
{:else}
  <form onsubmit={submit} oninput={bersihkan} onchange={bersihkan} novalidate>
    <nav class="bagian-nav" aria-label="Bagian formulir">
      {#each BAGIAN as bagian (bagian.id)}
        <button type="button" class="btn btn--ghost" onclick={() => keBagian(bagian.id)}>
          {bagian.label}
          {#if jumlahGalat(bagian.fields)}
            <span class="badge badge--danger badge--sm">{jumlahGalat(bagian.fields)} perlu diisi</span>
          {/if}
        </button>
      {/each}
    </nav>

    <section class="card mb-16 bagian" id="bagian-identitas" tabindex="-1" aria-label="Identitas dan klasifikasi">
      <div class="card__head">
        <div>
          <div class="card__title">Identitas &amp; Klasifikasi</div>
          <div class="card__sub">Data pokok aset sesuai kodefikasi BMD</div>
        </div>
        <Icon name="box" size={18} />
      </div>
      <div class="card__body">
        <div class="form-grid">
          <fieldset class="field span-2 kib-pilih">
            <legend class="field__label">Golongan KIB <span class="req">*</span></legend>
            <div class="kib-pilih__grid">
              {#each Object.entries(KIB_REF) as [code, ref] (code)}
                <label class="kib-opsi" class:is-dipilih={form.kib === code}>
                  <input
                    type="radio"
                    name="kib"
                    value={code}
                    checked={form.kib === code}
              disabled={isEdit}
                    onchange={() => onKibChange(code as KibCode)}
                  />
                  <span class="kib-opsi__kode">KIB {code}</span>
                  <span class="kib-opsi__nama">{ref.nama}</span>
                </label>
              {/each}
            </div>
            <span class="field__hint">Golongan menentukan pilihan kode rekening dan rincian teknis di bawah.</span>
          </fieldset>

          <div class="field span-2">
            <label class="field__label" for="kodeRekening-input">Kode Rekening (Permendagri 108/2016) <span class="req">*</span></label>
            <ComboBox
              label=""
              name="kodeRekening"
              placeholder="Cari kode atau nama rekening…"
              groups={kodefikasiGroups}
              value={form.kodefikasiId}
              disabled={kodeTerkunci || filteredKodefikasi.length === 0}
              searchable={true}
              onchange={(detail) => {
                const found = kodefikasiList.find((k) => k.id === detail.value)
                if (found) {
                  // Jenis barang yang diketik sendiri tidak ditimpa.
                  if (!form.jenis.trim() || form.jenis === form.namaRekening) form.jenis = found.nama
                  form.golongan = found.kode
                  form.kodefikasiId = found.id
                  form.kodeRekening = found.kode
                  form.namaRekening = found.nama
                  delete errors.kodeRekening
                }
              }}
            />
            {#if errors.kodeRekening}<span class="field__error">{errors.kodeRekening}</span>{/if}
            <span class="field__hint">
              {#if kodeTerkunci}
                KIB dan kode rekening hanya dapat diubah lewat
                <a href={`#/reklasifikasi?aset=${id}`}>pengajuan reklasifikasi</a>.
              {:else}
                Hanya kode pada KIB {form.kib} yang ditampilkan.
              {/if}
            </span>
          </div>

          <div class="field" class:span-2={!bisaMassal}>
            <label class="field__label" for="nama">Nama Aset <span class="req">*</span></label>
            <input
              id="nama"
              class="input"
              class:input--invalid={errors.nama}
              placeholder="mis. Laptop Lenovo ThinkPad T14"
              bind:value={form.nama}
            />
            {#if errors.nama}<span class="field__error">{errors.nama}</span>{/if}
          </div>

          {#if bisaMassal}
            <div class="field">
              <label class="field__label" for="jumlah">Jumlah Unit <span class="req">*</span></label>
              <input
                id="jumlah"
                type="number"
                inputmode="numeric"
                min="1"
                max={MAKS_JUMLAH_ASET}
                step="1"
                class="input"
                class:input--invalid={errors.jumlah}
                aria-describedby="jumlah-hint"
                bind:value={jumlah}
              />
              {#if errors.jumlah}<span class="field__error">{errors.jumlah}</span>{/if}
              <span class="field__hint" id="jumlah-hint">
                {#if jumlahUnit > 1}
                  Akan dibuat {jumlahUnit} aset dengan data yang sama; hanya kode register yang berbeda.
                {:else}
                  Isi lebih dari 1 untuk mendaftarkan beberapa barang yang sama sekaligus.
                {/if}
              </span>
              {#if jumlahUnit > 1 && identitasUnik.length}
                <span class="field__hint peringatan">
                  {identitasUnik.join(', ')} akan sama di seluruh {jumlahUnit} aset. Kosongkan bila tiap unit berbeda.
                </span>
              {/if}
            </div>
          {/if}

          <div class="field span-2">
            <label class="field__label" for="kodeRegister">Kode Register</label>
            <input id="kodeRegister" class="input mono" readonly value={form.kodeRegister} placeholder="Terisi setelah SKPD, lokasi, dan kode rekening dipilih" />
            {#if uraian}
              <span class="field__hint">
                Lokasi <span class="mono">{uraian.lokasi}</span>, barang <span class="mono">{uraian.barang}</span>,
                tahun {uraian.tahun}, nomor urut <span class="mono">{String(uraian.urut).padStart(6, '0')}</span>.
              </span>
            {/if}
            <span class="field__hint">
              {isEdit
                ? 'Disusun ulang otomatis bila tahun perolehan atau status intra/ekstrakomptabel berubah.'
                : registerAkhir
                  ? `Dibuat otomatis, dipakai berurutan sampai nomor urut ${registerAkhir.slice(-6)}.`
                  : 'Dibuat otomatis. Nomor urut pasti ditetapkan saat disimpan.'}
            </span>
          </div>

          <div class="field span-2">
            <label class="field__label" for="nibar">NIBAR</label>
            <input id="nibar" class="input mono" readonly value={isEdit ? form.nibar : form.kodeRegister} />
            <span class="field__hint">Kode register saat barang pertama kali diperoleh (Permendagri 47/2021). Unik dan tidak pernah berubah.</span>
          </div>
          <div class="field span-2">
            <label class="field__label" for="kode-label">Kode Label</label>
            <input id="kode-label" class="input mono" readonly value={form.kodeLabel} placeholder="Terisi otomatis saat disimpan" />
            <span class="field__hint">Penanda pendek pada stiker barang. Tidak berubah setelah dibuat.</span>
          </div>

          <div class="field span-2">
            <label class="field__label" for="jenis">Jenis Barang</label>
            <input id="jenis" class="input" bind:value={form.jenis} />
            <span class="field__hint">Terisi dari kode rekening dan boleh disesuaikan.</span>
          </div>

          <div class="field span-2">
            <label class="field__label" for="spesifikasi">Spesifikasi</label>
            <textarea id="spesifikasi" class="textarea" rows="2" bind:value={form.spesifikasi}></textarea>
          </div>
        </div>
      </div>
    </section>

    <section class="card mb-16 bagian" id="bagian-rincian" tabindex="-1" aria-label="Rincian teknis">
      <div class="card__head">
        <div>
          <div class="card__title">Rincian Teknis KIB {form.kib}</div>
          <div class="card__sub">{KIB_REF[form.kib].nama}. Tidak wajib; isi sesuai dokumen atau fisik barang.</div>
        </div>
        <Icon name="file" size={18} />
      </div>
      <div class="card__body">
        <div class="form-grid form-grid--3">
          {#each RINCIAN_KIB[form.kib] as f (form.kib + f.key)}
            <div class="field">
              <label class="field__label" for={f.key}>{f.label}</label>
              {#if f.tipe === 'uang'}
                <CurrencyInput id={f.key} bind:value={form.nilaiKontrak} showTerbilang={false} placeholder="0" />
              {:else if f.tipe === 'yaTidak'}
                <select id={f.key} class="select" value={form[f.key] ? 'ya' : 'tidak'} onchange={(e) => setRincian(f.key, e.currentTarget.value === 'ya')}>
                  <option value="tidak">{f.pilihan?.[0]}</option>
                  <option value="ya">{f.pilihan?.[1]}</option>
                </select>
              {:else if f.tipe === 'angka'}
                <input
                  id={f.key}
                  type="number"
                  inputmode="decimal"
                  min="0"
                  max={f.maks}
                  step="any"
                  class="input"
                  class:input--invalid={errors[f.key]}
                  value={form[f.key] || ''}
                  onchange={(e) => setRincian(f.key, Number(e.currentTarget.value) || 0)}
                />
              {:else}
                <input
                  id={f.key}
                  type={f.tipe === 'tanggal' ? 'date' : 'text'}
                  class="input"
                  placeholder={f.contoh}
                  value={String(form[f.key])}
                  oninput={(e) => setRincian(f.key, e.currentTarget.value)}
                />
              {/if}
              {#if errors[f.key]}<span class="field__error">{errors[f.key]}</span>{/if}
            </div>
          {/each}
        </div>
      </div>
    </section>

    <section class="card mb-16 bagian" id="bagian-lokasi" tabindex="-1" aria-label="Lokasi dan pengguna">
      <div class="card__head">
        <div>
          <div class="card__title">Lokasi &amp; Pengguna</div>
          <div class="card__sub">SKPD, unit kerja, dan lokasi penempatan aset</div>
        </div>
        <Icon name="mapPin" size={18} />
      </div>
      <div class="card__body">
        <div class="form-grid">
          <div class="field span-2">
            <label class="field__label" for="skpd">SKPD Pengguna <span class="req">*</span></label>
            <select
              id="skpd"
              class="select"
              class:select--invalid={errors.skpdId}
              value={form.skpdId}
              disabled={isEdit}
              onchange={(e) => onSkpdChange(e.currentTarget.value)}
            >
              <option value="">Pilih SKPD…</option>
              {#each skpdList.filter((s) => s.aktif || s.id === form.skpdId) as skpd (skpd.id)}
                <option value={skpd.id}>{skpd.kode} {skpd.nama}</option>
              {/each}
            </select>
            {#if errors.skpdId}<span class="field__error">{errors.skpdId}</span>{/if}
            {#if isEdit}
              <span class="field__hint">
                SKPD, lokasi, dan ruangan yang sudah tercatat hanya dapat diubah lewat
                <a href={`#/mutasi?aset=${id}`}>mutasi barang</a>.
              </span>
            {/if}
          </div>

          <div class="field">
            <label class="field__label" for="unitKerja">Unit Kerja</label>
            <input id="unitKerja" class="input" bind:value={form.unitKerja} placeholder="mis. Sub Bagian Umum" />
          </div>

          <div class="field">
            <label class="field__label" for="lokasi">Lokasi <span class="req">*</span></label>
            <select
              id="lokasi"
              class="select"
              class:select--invalid={errors.lokasiId}
              value={form.lokasiId}
              disabled={isEdit}
              onchange={(e) => onLokasiChange(e.currentTarget.value)}
            >
              <option value="">Pilih lokasi…</option>
              {#each lokasiTersedia as loc (loc.id)}
                <option value={loc.id}>{loc.nama}</option>
              {/each}
            </select>
            {#if errors.lokasiId}<span class="field__error">{errors.lokasiId}</span>{/if}
          </div>

          <div class="field">
            <label class="field__label" for="ruangan">Ruangan</label>
            <input id="ruangan" class="input" bind:value={form.ruangan} disabled={Boolean(ruanganAwal)} placeholder="mis. Ruang 201" />
          </div>

          <div class="field">
            <label class="field__label" for="pengurus">Pengurus Barang</label>
            <input id="pengurus" class="input" bind:value={form.pengurusBarang} />
          </div>

          <div class="field">
            <label class="field__label" for="pj">Penanggung Jawab</label>
            <input id="pj" class="input" bind:value={form.penanggungJawab} placeholder="mis. Kepala Bidang" />
          </div>

          <div class="field span-2">
            <label class="field__label" for="alamat">Alamat Lokasi</label>
            <textarea
              id="alamat"
              class="textarea"
              rows="2"
              placeholder="Nama jalan, nomor gedung, kelurahan, kecamatan..."
              bind:value={form.alamat}
            ></textarea>
          </div>

          <div class="field">
            <label class="field__label" for="latitude">Latitude (Garis Lintang)</label>
            <input
              id="latitude"
              type="number"
              step="any"
              class="input mono"
              class:input--invalid={errors.latitude}
              placeholder="-6.917500"
              bind:value={form.latitude}
              oninput={onManualCoordInput}
            />
            {#if errors.latitude}
              <span class="field__error">{errors.latitude}</span>
            {:else}
              <span class="field__hint">Contoh: -6.917500</span>
            {/if}
          </div>

          <div class="field">
            <label class="field__label" for="longitude">Longitude (Garis Bujur)</label>
            <input
              id="longitude"
              type="number"
              step="any"
              class="input mono"
              class:input--invalid={errors.longitude}
              placeholder="107.619100"
              bind:value={form.longitude}
              oninput={onManualCoordInput}
            />
            {#if errors.longitude}
              <span class="field__error">{errors.longitude}</span>
            {:else}
              <span class="field__hint">Contoh: 107.619100</span>
            {/if}
          </div>

          <div class="field span-2">
            <div class="row row--between mb-6" style="align-items:center">
              <span class="field__label" style="margin-bottom:0">
                Peta Penentuan Titik &amp; Pencarian Alamat
              </span>
              <span class="text-xs text-muted">
                Pilih hasil pencarian atau klik / geser marker di peta untuk mengisi latitude, longitude, dan alamat secara otomatis
              </span>
            </div>
            <LocationPicker
              latitude={form.latitude !== '' && form.latitude !== null && form.latitude !== undefined ? Number(form.latitude) : undefined}
              longitude={form.longitude !== '' && form.longitude !== null && form.longitude !== undefined ? Number(form.longitude) : undefined}
              address={form.alamat}
              onSelectLocation={handleLocationSelect}
              onClearLocation={handleClearLocation}
            />
          </div>
        </div>
      </div>
    </section>

    <section class="card mb-16 bagian" id="bagian-nilai" tabindex="-1" aria-label="Perolehan, nilai, dan kondisi">
      <div class="card__head">
        <div>
          <div class="card__title">Perolehan, Nilai &amp; Kondisi</div>
          <div class="card__sub">Informasi akuntansi dan status penggunaan aset</div>
        </div>
        <Icon name="coins" size={18} />
      </div>
      <div class="card__body">
        <div class="form-grid form-grid--3">
          <div class="field">
            <label class="field__label" for="tanggal">Tanggal Perolehan <span class="req">*</span></label>
            <input
              id="tanggal"
              type="date"
              class="input"
              class:input--invalid={errors.tanggalPerolehan}
              bind:value={form.tanggalPerolehan}
            />
            {#if errors.tanggalPerolehan}<span class="field__error">{errors.tanggalPerolehan}</span>{/if}
          </div>

          <div class="field">
            <label class="field__label" for="tanggalDokumen">Tanggal Dokumen (BAST) <span class="req">*</span></label>
            <input
              id="tanggalDokumen"
              type="date"
              class="input"
              class:input--invalid={errors.tanggalDokumen}
              bind:value={form.tanggalDokumen}
            />
            {#if errors.tanggalDokumen}
              <span class="field__error">{errors.tanggalDokumen}</span>
            {:else}
              <span class="field__hint">Tanggal pada Berita Acara Serah Terima.</span>
            {/if}
          </div>

          <div class="field">
            <label class="field__label" for="umur">Umur Ekonomis (tahun)</label>
            <input id="umur" type="number" min="0" class="input" bind:value={form.umurEkonomis} readonly={umurDariAturan !== null} />
            <span class="field__hint">
              {#if umurDariAturan !== null && aturanUmur}
                Mengikuti aturan kode barang level {KODEFIKASI_LEVEL_LABEL[aturanUmur.level]}. Ubah di Pengaturan.
              {:else}
                0 = tidak disusutkan (mis. tanah)
              {/if}
            </span>
          </div>

          <div class="span-3 nilai-panel">
            <div class="nilai-panel__head">
              <div>
                <div class="nilai-panel__title">Komponen Nilai Perolehan{jumlahUnit > 1 ? ' per unit' : ''}</div>
                <div class="nilai-panel__sub">
                  Nilai perolehan dijumlahkan otomatis dari komponen di bawah ini.
                </div>
              </div>
            </div>

            {#snippet inputKomponen(key: keyof NilaiKomponen)}
              <div class="field">
                <label class="field__label" for={`komponen-${key}`}>
                  {NILAI_KOMPONEN_LABEL[key]}
                  {#if key === 'hargaBeli'}<span class="req">*</span>{/if}
                </label>
                <CurrencyInput
                  id={`komponen-${key}`}
                  bind:value={form.komponen[key]}
                  showTerbilang={false}
                  placeholder="0"
                />
              </div>
            {/snippet}

            {@render inputKomponen('hargaBeli')}
            <details class="biaya-lain" open={NILAI_KOMPONEN_KEYS.some((key) => key !== 'hargaBeli' && form.komponen[key] > 0)}>
              <summary>Biaya tambahan (pengiriman, pengujian, administrasi, dan lainnya)</summary>
              <div class="komponen-grid">
                {#each NILAI_KOMPONEN_KEYS.filter((key) => key !== 'hargaBeli') as key (key)}
                  {@render inputKomponen(key)}
                {/each}
              </div>
            </details>

            <div class="nilai-total">
              <div>
                <div class="nilai-total__label">Nilai Perolehan</div>
                <div class="nilai-total__hint">Hasil penjumlahan seluruh komponen biaya</div>
              </div>
              <div class="nilai-total__value" class:input--invalid={errors.nilaiPerolehan}>
                {formatRupiah(nilaiTotal)}
              </div>
            </div>
            {#if errors.nilaiPerolehan}
              <span class="field__error">{errors.nilaiPerolehan}</span>
            {/if}
          </div>

          <div class="field">
            <label class="field__label" for="cara">Cara Perolehan</label>
            <select id="cara" class="select" value={form.caraPerolehan} onchange={(e) => (form.caraPerolehan = e.currentTarget.value as CaraPerolehan)}>
              {#each Object.entries(CARA_PEROLEHAN_LABEL) as [value, label] (value)}
                <option {value}>{label}</option>
              {/each}
            </select>
          </div>

          <div class="field">
            <label class="field__label" for="sumber">Sumber Dana <span class="req">*</span></label>
            <select id="sumber" class="select" class:input--invalid={errors.sumberDana} bind:value={form.sumberDana}>
              <option value="" disabled>Pilih sumber dana</option>
              {#if sumberDiLuarMaster}<option value={form.sumberDana}>{form.sumberDana} (tidak ada di master)</option>{/if}
              {#each opsiSumber as nama (nama)}
                <option value={nama}>{nama}</option>
              {/each}
            </select>
            {#if !opsiSumber.length}
              <span class="field__hint">Master belum punya sumber dana untuk cara perolehan ini. <a href="#/master?tab=dana">Tambah di Master Data</a>.</span>
            {/if}
            {#if errors.sumberDana}<span class="field__error">{errors.sumberDana}</span>{/if}
          </div>

          <div class="field">
            <label class="field__label" for="dokumen">Nomor Dokumen (SP2D/BAST)</label>
            <input id="dokumen" class="input mono" bind:value={form.nomorDokumen} />
          </div>

          <div class="field">
            <label class="field__label" for="komptabilitas">Komptabilitas</label>
            <select
              id="komptabilitas"
              class="select"
              value={form.komptabilitas}
              onchange={(e) => onKomptabilitasChange(e.currentTarget.value)}
            >
              {#each Object.entries(KOMPTABILITAS_LABEL) as [value, label] (value)}
                <option {value}>{label}</option>
              {/each}
            </select>
            {#if komptabilitasManual}
              <span class="field__hint">
                Ditentukan manual.
                <button type="button" class="link-btn" onclick={resetKomptabilitasManual}>Ikuti aturan</button>
              </span>
            {:else}
              <span class="field__hint">
                {#if aturanKib === 'OTOMATIS'}
                  Otomatis: nilai {nilaiTotal >= komptabilitasConfig.ambangNilai ? 'mencapai' : 'di bawah'} ambang {formatRupiah(komptabilitasConfig.ambangNilai)}.
                {:else}
                  Otomatis dari aturan KIB {form.kib}.
                {/if}
              </span>
            {/if}
          </div>

          <div class="field">
            <label class="field__label" for="kondisi">Kondisi</label>
            <select id="kondisi" class="select" value={form.kondisi} onchange={(e) => (form.kondisi = e.currentTarget.value as Kondisi)}>
              {#each Object.entries(KONDISI_LABEL) as [value, label] (value)}
                <option {value}>{label}</option>
              {/each}
            </select>
          </div>

          <div class="field">
            <label class="field__label" for="status">Status Penggunaan</label>
            <select id="status" class="select" value={form.status} onchange={(e) => (form.status = e.currentTarget.value as AssetStatus)}>
              {#each Object.entries(STATUS_LABEL) as [value, label] (value)}
                <!-- Status hapus dan musnah hanya lahir dari proses penghapusan. -->
                <option {value} disabled={(value === 'DIHAPUSKAN' || value === 'DIMUSNAHKAN') && form.status !== value}>{label}</option>
              {/each}
            </select>
          </div>

        </div>
      </div>
    </section>

    <section class="card mb-16 bagian" id="bagian-foto" tabindex="-1" aria-label="Foto aset">
      <div class="card__head">
        <div>
          <div class="card__title">Foto Aset</div>
          <div class="card__sub">Unggah beberapa foto sebagai bukti visual kondisi aset</div>
        </div>
        <Icon name="image" size={18} />
      </div>
      <div class="card__body">
        <div class="foto-upload">
          <label class="foto-drop" class:disabled={uploadingFoto || foto.length >= MAX_FOTO}>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={uploadingFoto || foto.length >= MAX_FOTO}
              onchange={onFotoChange}
            />
            <span class="foto-drop__icon"><Icon name="upload" size={20} /></span>
            <span class="foto-drop__title">
              {uploadingFoto ? 'Memuat foto…' : 'Pilih atau seret foto ke sini'}
            </span>
            <span class="foto-drop__hint">
              Maksimal {MAX_FOTO} foto, masing-masing 2 MB. JPG, PNG, atau WEBP.
            </span>
          </label>

          {#if foto.length}
            <div class="foto-grid">
              {#each foto as item, index (item.id)}
                <figure class="foto-item">
                  <img src={item.url} alt={item.nama} />
                  {#if index === 0}
                    <span class="foto-item__badge">Foto utama</span>
                  {/if}
                  <div class="foto-item__actions">
                    {#if index > 0}
                      <button
                        type="button"
                        class="btn btn--icon btn--sm"
                        title="Jadikan foto utama"
                        aria-label={`Jadikan ${item.nama} foto utama`}
                        onclick={() => jadikanFotoUtama(item.id)}
                      >
                        <Icon name="star" size={14} />
                      </button>
                    {/if}
                    <button
                      type="button"
                      class="btn btn--icon btn--sm btn--danger-ghost"
                      title="Hapus foto"
                      aria-label={`Hapus foto ${item.nama}`}
                      onclick={() => hapusFoto(item.id)}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                  <figcaption class="foto-item__meta">
                    <span class="foto-item__name" title={item.nama}>{item.nama}</span>
                    <span class="foto-item__size">{formatBytes(item.ukuran)}</span>
                  </figcaption>
                </figure>
              {/each}
            </div>
          {:else}
            <p class="foto-empty">Belum ada foto. Foto pertama otomatis menjadi foto utama aset.</p>
          {/if}
        </div>
      </div>
    </section>

    <section class="card mb-16 bagian" id="bagian-dokumen" tabindex="-1" aria-label="Dokumen aset">
      <div class="card__head">
        <div>
          <div class="card__title">Dokumen Pendukung</div>
          <div class="card__sub">Bukti perolehan dan kepemilikan barang</div>
        </div>
        <Icon name="file" size={18} />
      </div>
      <div class="card__body">
        <DokumenAset bind:dokumen={dokumenLain} kib={form.kib} dibayar={berpagu(form.caraPerolehan)} />
      </div>
    </section>

    <div class="bar-simpan">
      <div class="bar-simpan__ringkas" aria-live="polite">
        {#if jumlahUnit > 1}
          <strong>{formatRupiah(nilaiTotal * jumlahUnit)}</strong>
          <span>{jumlahUnit} unit x {formatRupiah(nilaiTotal)}</span>
        {:else}
          <strong>{formatRupiah(nilaiTotal)}</strong>
          <span>Nilai perolehan. Kolom bertanda * wajib diisi.</span>
        {/if}
      </div>
      <div class="row gap-8">
        <a class="btn btn--lg" href={isEdit && id ? `#/aset/${id}` : '#/aset'}>Batal</a>
        <button class="btn btn--primary btn--lg" type="submit" disabled={saving}>
          {saving ? 'Menyimpan…' : isEdit ? 'Simpan Perubahan' : jumlahUnit > 1 ? `Simpan ${jumlahUnit} Aset` : 'Simpan Aset'}
        </button>
      </div>
    </div>
  </form>

  <Modal open={konfirmasiOpen} title={`Buat ${jumlahUnit} aset?`} onclose={() => !saving && (konfirmasiOpen = false)}>
    <dl class="ringkas">
      <div><dt>Barang</dt><dd>{form.nama}</dd></div>
      <div><dt>Golongan</dt><dd>KIB {form.kib}, {KIB_REF[form.kib].nama}</dd></div>
      <div><dt>SKPD</dt><dd>{form.skpdNama}</dd></div>
      <div><dt>Register</dt><dd class="mono">{form.kodeRegister} sampai nomor urut {registerAkhir.slice(-6)}</dd></div>
      <div><dt>Nilai per unit</dt><dd>{formatRupiah(nilaiTotal)}</dd></div>
      <div><dt>Total nilai</dt><dd><strong>{formatRupiah(nilaiTotal * jumlahUnit)}</strong></dd></div>
    </dl>
    {#if identitasUnik.length}
      <p class="field__hint peringatan">{identitasUnik.join(', ')} akan sama di seluruh aset.</p>
    {/if}
    {#snippet footer()}
      <button type="button" class="btn" disabled={saving} onclick={() => (konfirmasiOpen = false)}>Periksa lagi</button>
      <button type="button" class="btn btn--primary" disabled={saving} onclick={simpan}>
        {saving ? 'Menyimpan…' : `Buat ${jumlahUnit} aset`}
      </button>
    {/snippet}
  </Modal>
{/if}

<style>
  @media (max-width: 640px) {
    form :global(.btn),
    form :global(.select),
    form :global(.input),
    form :global(.combobox__toggle) {
      min-height: 44px;
    }
    .kib-pilih__grid {
      grid-template-columns: 1fr 1fr !important;
    }
  }
  .bagian-nav {
    position: sticky;
    top: var(--topbar-h);
    z-index: 5;
    display: flex;
    gap: 4px;
    overflow-x: auto;
    padding: 8px 0;
    margin-bottom: 8px;
    background: var(--bg);
    border-bottom: 1px solid var(--border);
  }
  .bagian-nav .btn {
    flex: none;
    min-height: 44px;
  }
  .bagian {
    scroll-margin-top: calc(var(--topbar-h) + 72px);
  }
  .kib-pilih {
    border: 0;
    margin: 0;
    padding: 0;
  }
  .kib-pilih legend {
    margin-bottom: 6px;
    padding: 0;
  }
  .kib-pilih__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 8px;
  }
  .kib-opsi {
    display: grid;
    grid-template-columns: auto 1fr;
    align-content: center;
    column-gap: 8px;
    min-height: 56px;
    padding: 8px 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }
  .kib-opsi:hover {
    border-color: var(--brand);
  }
  .kib-opsi.is-dipilih {
    border-color: var(--brand);
    background: var(--brand-soft);
    box-shadow: inset 0 0 0 1px var(--brand);
  }
  .kib-opsi input {
    grid-row: span 2;
    align-self: center;
    accent-color: var(--brand);
    cursor: pointer;
  }
  .kib-opsi__kode {
    font-weight: 700;
    font-size: 12.5px;
  }
  .kib-opsi__nama {
    font-size: 11.5px;
    color: var(--text-2);
    line-height: 1.35;
  }
  .peringatan {
    color: var(--warning);
    font-weight: 600;
  }
  .biaya-lain summary {
    cursor: pointer;
    min-height: 44px;
    display: list-item;
    align-content: center;
    font-size: 12.5px;
    color: var(--text-2);
  }
  .biaya-lain .komponen-grid {
    margin-top: 8px;
  }
  .bar-simpan {
    position: sticky;
    bottom: 0;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .bar-simpan__ringkas {
    display: grid;
    font-variant-numeric: tabular-nums;
  }
  .bar-simpan__ringkas strong {
    font-size: 18px;
  }
  .bar-simpan__ringkas span {
    font-size: 11.5px;
    color: var(--text-2);
  }
  .ringkas {
    margin: 0;
    display: grid;
    gap: 8px;
  }
  .ringkas div {
    display: grid;
    grid-template-columns: 120px 1fr;
    gap: 8px;
  }
  .ringkas dt {
    color: var(--text-2);
  }
  .ringkas dd {
    margin: 0;
  }
  .nilai-panel {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface-2);
    padding: 14px;
    display: grid;
    gap: 12px;
  }
  .nilai-panel__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .nilai-panel__title {
    font-size: 12.5px;
    font-weight: 650;
    color: var(--text);
  }
  .nilai-panel__sub {
    font-size: 11.5px;
    color: var(--muted);
    margin-top: 2px;
  }
  .komponen-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .nilai-total {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px dashed var(--border-strong);
    padding-top: 12px;
  }
  .nilai-total__label {
    font-size: 12px;
    font-weight: 650;
    color: var(--text);
  }
  .nilai-total__hint {
    font-size: 11px;
    color: var(--muted);
    margin-top: 1px;
  }
  .nilai-total__value {
    font-size: 19px;
    font-weight: 700;
    color: var(--brand);
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
  }
  .nilai-total__value.input--invalid {
    color: var(--danger);
    background: none;
    border: 0;
    padding: 0;
  }
  .link-btn {
    background: none;
    border: 0;
    padding: 0;
    font: inherit;
    color: var(--brand);
    cursor: pointer;
    text-decoration: underline;
  }
  .foto-upload {
    display: grid;
    gap: 14px;
  }
  .foto-drop {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 22px 16px;
    border: 1.5px dashed var(--border-strong);
    border-radius: var(--radius);
    background: var(--surface-2);
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s ease, background 0.15s ease;
  }
  .foto-drop:hover {
    border-color: var(--brand);
    background: var(--brand-soft);
  }
  .foto-drop:focus-within {
    outline: 2px solid var(--brand);
    outline-offset: 2px;
  }
  .foto-drop.disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .foto-drop input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: inherit;
  }
  .foto-drop__icon {
    color: var(--brand);
  }
  .foto-drop__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }
  .foto-drop__hint {
    font-size: 11.5px;
    color: var(--muted);
  }
  .foto-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .foto-item {
    position: relative;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface);
  }
  .foto-item img {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    background: var(--surface-2);
  }
  .foto-item__badge {
    position: absolute;
    top: 8px;
    left: 8px;
    background: rgba(15, 23, 42, 0.72);
    color: #fff;
    font-size: 10.5px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
  }
  .foto-item__meta {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 8px 10px;
    min-width: 0;
  }
  .foto-item__name {
    font-size: 12px;
    font-weight: 550;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .foto-item__size {
    font-size: 10.5px;
    color: var(--muted);
  }
  .foto-item__actions {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    gap: 4px;
  }
  .foto-item__actions :global(.btn) {
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(4px);
    color: #0f172a;
  }
  .foto-item__actions :global(.btn--danger-ghost) {
    color: var(--danger);
  }
  .foto-empty {
    font-size: 12px;
    color: var(--muted);
    margin: 0;
  }
  @media (max-width: 900px) {
    .komponen-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 640px) {
    .komponen-grid,
    .foto-grid {
      grid-template-columns: 1fr;
    }
    .nilai-total {
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }
  }
</style>

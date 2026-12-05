<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import L from 'leaflet'
  import Icon from '$lib/components/Icon.svelte'

  interface Props {
    latitude?: number | null
    longitude?: number | null
    address?: string
    readonly?: boolean
    height?: string
    onSelectLocation?: (data: {
      lat: number
      lng: number
      address: string
      source: 'search' | 'manual' | 'gps'
    }) => void
    onClearLocation?: () => void
  }

  let {
    latitude = $bindable(undefined),
    longitude = $bindable(undefined),
    address = '',
    readonly = false,
    height = '360px',
    onSelectLocation,
    onClearLocation,
  }: Props = $props()

  let mapContainer: HTMLDivElement | null = $state(null)
  let map: L.Map | null = null
  let marker: L.Marker | null = null

  let searchQuery = $state('')
  let searchResults = $state<Array<{
    id: number
    display_name: string
    lat: number
    lng: number
    type: string
  }>>([])
  let isSearching = $state(false)
  let searchError = $state('')
  let showResults = $state(false)
  let isGeocoding = $state(false)
  let statusMessage = $state('')
  let isLocating = $state(false)
  let searchInputRef: HTMLInputElement | null = $state(null)

  // Default coordinate: Jawa Barat / Bandung area (pusat default demo SIMBMD)
  const DEFAULT_LAT = -6.9175
  const DEFAULT_LNG = 107.6191
  const DEFAULT_ZOOM = 13

  const createPinIcon = () => {
    return L.divIcon({
      className: 'simbmd-map-pin',
      html: `
        <div class="pin-marker">
          <div class="pin-pulse"></div>
          <div class="pin-body">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
          </div>
          <div class="pin-tip"></div>
        </div>
      `,
      iconSize: [32, 42],
      iconAnchor: [16, 42],
      popupAnchor: [0, -40],
    })
  }

  const setMarkerPosition = (lat: number, lng: number, pan = true) => {
    if (!map) return

    if (!marker) {
      marker = L.marker([lat, lng], {
        icon: createPinIcon(),
        draggable: !readonly,
        title: 'Geser marker untuk menyesuaikan lokasi',
      }).addTo(map)

      if (!readonly) {
        marker.on('dragend', handleMarkerDragEnd)
      }
    } else {
      marker.setLatLng([lat, lng])
    }

    if (pan) {
      map.flyTo([lat, lng], Math.max(map.getZoom(), 16), { duration: 0.8 })
    }
  }

  const reverseGeocode = async (lat: number, lng: number): Promise<string> => {
    isGeocoding = true
    statusMessage = 'Mengambil nama alamat dari titik...'
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`
      const res = await fetch(url, {
        headers: {
          'Accept-Language': 'id,en',
        },
      })
      if (!res.ok) throw new Error('Status ' + res.status)
      const data = await res.json()
      const addr = data.address || {}
      const parts: string[] = []

      const road = addr.road || addr.pedestrian || addr.building || addr.street || addr.amenity
      const num = addr.house_number
      if (road) parts.push(num ? `${road} No. ${num}` : road)

      const hamlet = addr.village || addr.suburb || addr.neighbourhood || addr.quarter || addr.kelurahan
      if (hamlet && !parts.includes(hamlet)) parts.push(hamlet)

      const district = addr.city_district || addr.subdistrict || addr.kecamatan
      if (district && !parts.includes(district)) parts.push(district)

      const city = addr.city || addr.town || addr.municipality || addr.county || addr.kabupaten
      if (city && !parts.includes(city)) parts.push(city)

      const state = addr.state
      if (state && !parts.includes(state)) parts.push(state)

      const postcode = addr.postcode
      if (postcode) parts.push(postcode)

      const formatted = parts.length > 0 ? parts.join(', ') : (data.display_name || '')
      statusMessage = 'Alamat diperbarui dari titik peta'
      setTimeout(() => {
        if (statusMessage === 'Alamat diperbarui dari titik peta') statusMessage = ''
      }, 3500)
      return formatted
    } catch {
      statusMessage = 'Koordinat tersimpan. Gagal memuat alamat otomatis.'
      setTimeout(() => {
        if (statusMessage.startsWith('Koordinat tersimpan')) statusMessage = ''
      }, 3500)
      return ''
    } finally {
      isGeocoding = false
    }
  }

  const executeSearch = async () => {
    const q = searchQuery.trim()
    if (q.length < 3) {
      searchError = 'Ketik minimal 3 karakter untuk pencarian.'
      searchResults = []
      showResults = true
      return
    }
    isSearching = true
    searchError = ''
    searchResults = []
    showResults = true

    try {
      // Prioritaskan pencarian di Indonesia (countrycodes=id)
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&addressdetails=1&limit=6&countrycodes=id`
      const res = await fetch(url, {
        headers: {
          'Accept-Language': 'id,en',
        },
      })
      if (!res.ok) throw new Error('Status ' + res.status)
      const data = await res.json()
      if (!Array.isArray(data) || data.length === 0) {
        // Fallback pencarian tanpa batasan negara jika hasil lokal kosong
        const fallbackRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&addressdetails=1&limit=6`,
          { headers: { 'Accept-Language': 'id,en' } },
        )
        const fallbackData = await fallbackRes.json()
        if (!Array.isArray(fallbackData) || fallbackData.length === 0) {
          searchError = 'Alamat atau lokasi tidak ditemukan. Gunakan kata kunci lain atau klik langsung di peta.'
          return
        }
        searchResults = fallbackData.map((item: any) => ({
          id: item.place_id,
          display_name: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          type: item.type || item.class || 'Lokasi',
        }))
      } else {
        searchResults = data.map((item: any) => ({
          id: item.place_id,
          display_name: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          type: item.type || item.class || 'Lokasi',
        }))
      }
    } catch {
      searchError = 'Gagal mencari alamat. Periksa koneksi internet Anda.'
    } finally {
      isSearching = false
    }
  }

  const selectSearchResult = (item: { display_name: string; lat: number; lng: number }) => {
    showResults = false
    searchQuery = item.display_name
    setMarkerPosition(item.lat, item.lng, true)
    onSelectLocation?.({
      lat: item.lat,
      lng: item.lng,
      address: item.display_name,
      source: 'search',
    })
  }

  const handleMapClick = async (e: L.LeafletMouseEvent) => {
    if (readonly) return
    const { lat, lng } = e.latlng
    setMarkerPosition(lat, lng, false)
    const fetchedAddress = await reverseGeocode(lat, lng)
    onSelectLocation?.({
      lat,
      lng,
      address: fetchedAddress || address,
      source: 'manual',
    })
  }

  const handleMarkerDragEnd = async () => {
    if (!marker || readonly) return
    const { lat, lng } = marker.getLatLng()
    const fetchedAddress = await reverseGeocode(lat, lng)
    onSelectLocation?.({
      lat,
      lng,
      address: fetchedAddress || address,
      source: 'manual',
    })
  }

  const locateMe = () => {
    if (!navigator.geolocation) {
      statusMessage = 'Perangkat tidak mendukung geolokasi GPS.'
      return
    }
    isLocating = true
    statusMessage = 'Mendeteksi titik koordinat perangkat...'
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setMarkerPosition(lat, lng, true)
        const fetchedAddress = await reverseGeocode(lat, lng)
        onSelectLocation?.({
          lat,
          lng,
          address: fetchedAddress || address,
          source: 'gps',
        })
        isLocating = false
      },
      (err) => {
        isLocating = false
        statusMessage = err.code === 1 ? 'Izin lokasi tidak diberikan oleh browser.' : 'Gagal memperoleh lokasi GPS.'
        setTimeout(() => {
          if (statusMessage.startsWith('Izin') || statusMessage.startsWith('Gagal')) statusMessage = ''
        }, 4000)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const clearLocation = () => {
    if (readonly) return
    if (marker) {
      marker.remove()
      marker = null
    }
    searchQuery = ''
    showResults = false
    statusMessage = 'Titik lokasi telah dihapus.'
    setTimeout(() => {
      if (statusMessage.startsWith('Titik')) statusMessage = ''
    }, 2500)
    onClearLocation?.()
  }

  onMount(() => {
    if (!mapContainer) return

    const initialLat = typeof latitude === 'number' && !isNaN(latitude) ? latitude : DEFAULT_LAT
    const initialLng = typeof longitude === 'number' && !isNaN(longitude) ? longitude : DEFAULT_LNG
    const hasInitialCoord = typeof latitude === 'number' && typeof longitude === 'number' && !isNaN(latitude) && !isNaN(longitude)

    map = L.map(mapContainer, {
      center: [initialLat, initialLng],
      zoom: hasInitialCoord ? 16 : DEFAULT_ZOOM,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> kontributor',
    }).addTo(map)

    if (hasInitialCoord) {
      setMarkerPosition(initialLat, initialLng, false)
    }

    if (!readonly) {
      map.on('click', handleMapClick)
    }

    // Leaflet rendering sync in responsive layouts
    setTimeout(() => {
      map?.invalidateSize()
    }, 200)
  })

  onDestroy(() => {
    if (map) {
      map.remove()
      map = null
    }
  })

  // Watch external changes to coordinates
  $effect(() => {
    if (!map) return
    const hasCoords = typeof latitude === 'number' && typeof longitude === 'number' && !isNaN(latitude) && !isNaN(longitude)
    if (hasCoords) {
      if (!marker) {
        setMarkerPosition(latitude as number, longitude as number, true)
      } else {
        const cur = marker.getLatLng()
        if (Math.abs(cur.lat - (latitude as number)) > 0.000001 || Math.abs(cur.lng - (longitude as number)) > 0.000001) {
          setMarkerPosition(latitude as number, longitude as number, false)
        }
      }
    } else if (marker && (latitude === undefined || latitude === null)) {
      marker.remove()
      marker = null
    }
  })
</script>

<div class="location-picker">
  {#if !readonly}
    <div class="location-picker__toolbar">
      <div class="location-picker__search-wrap">
        <label for="map-search-input" class="sr-only">Cari alamat atau nama tempat</label>
        <div class="location-picker__search-box">
          <Icon name="search" size={16} class="location-picker__search-icon" />
          <input
            id="map-search-input"
            bind:this={searchInputRef}
            class="input location-picker__search-input"
            type="search"
            placeholder="Ketik alamat atau nama tempat... (mis. Balai Kota, Jl. Merdeka)"
            bind:value={searchQuery}
            onkeydown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                executeSearch()
              } else if (e.key === 'Escape') {
                showResults = false
              }
            }}
          />
          {#if searchQuery}
            <button
              type="button"
              class="location-picker__clear-btn"
              onclick={() => {
                searchQuery = ''
                showResults = false
                searchInputRef?.focus()
              }}
              aria-label="Bersihkan pencarian"
            >
              <Icon name="x" size={14} />
            </button>
          {/if}
        </div>
        <button
          type="button"
          class="btn btn--primary location-picker__btn-search"
          onclick={executeSearch}
          disabled={isSearching}
        >
          <Icon name={isSearching ? 'loader' : 'search'} size={15} />
          <span>{isSearching ? 'Mencari...' : 'Cari'}</span>
        </button>
      </div>

      <div class="location-picker__actions">
        <button
          type="button"
          class="btn btn--ghost btn--sm location-picker__action-btn"
          onclick={locateMe}
          disabled={isLocating}
          title="Gunakan posisi GPS perangkat saat ini"
        >
          <Icon name="crosshair" size={15} />
          <span>{isLocating ? 'Mendeteksi...' : 'Lokasi Saya'}</span>
        </button>

        {#if typeof latitude === 'number' && typeof longitude === 'number'}
          <button
            type="button"
            class="btn btn--ghost btn--sm location-picker__action-btn btn--danger-soft"
            onclick={clearLocation}
            title="Hapus titik koordinat pada peta"
          >
            <Icon name="trash" size={14} />
            <span>Hapus Titik</span>
          </button>
        {/if}
      </div>

      {#if showResults}
        <div class="location-picker__results-card" role="region" aria-label="Hasil pencarian alamat">
          <div class="location-picker__results-header">
            <span>Hasil Pencarian</span>
            <button
              type="button"
              class="btn btn--xs btn--ghost"
              onclick={() => (showResults = false)}
              aria-label="Tutup daftar hasil"
            >
              <Icon name="x" size={14} /> Tutup
            </button>
          </div>

          {#if isSearching}
            <div class="location-picker__loading-state">
              <Icon name="refresh" size={16} /> Sedang mencari lokasi...
            </div>
          {:else if searchError}
            <div class="location-picker__error-state">
              <Icon name="alert" size={16} />
              <span>{searchError}</span>
            </div>
          {:else if searchResults.length === 0}
            <div class="location-picker__empty-state">
              <Icon name="info" size={16} />
              <span>Tidak ada hasil yang cocok. Coba kata kunci yang lebih spesifik.</span>
            </div>
          {:else}
            <ul class="location-picker__results-list">
              {#each searchResults as item (item.id)}
                <li>
                  <button
                    type="button"
                    class="location-picker__result-item"
                    onclick={() => selectSearchResult(item)}
                  >
                    <Icon name="mapPin" size={16} class="location-picker__result-icon" />
                    <div class="location-picker__result-text">
                      <div class="location-picker__result-title">{item.display_name}</div>
                      <div class="location-picker__result-meta mono">
                        Lat: {item.lat.toFixed(6)}, Lng: {item.lng.toFixed(6)}
                      </div>
                    </div>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  <div class="location-picker__map-wrap" style="height: {height}">
    <div bind:this={mapContainer} class="location-picker__map" aria-label="Peta interaktif penentuan lokasi"></div>

    {#if !readonly}
      <div class="location-picker__hint-badge">
        <Icon name="info" size={14} />
        <span>Klik peta atau geser marker untuk menentukan koordinat secara manual.</span>
      </div>
    {/if}

    {#if isGeocoding}
      <div class="location-picker__overlay-loading">
        <Icon name="refresh" size={15} />
        <span>Mengambil alamat...</span>
      </div>
    {/if}
  </div>

  <div class="location-picker__footer">
    <div class="location-picker__coord-info">
      <span class="location-picker__coord-label">Status Koordinat:</span>
      {#if typeof latitude === 'number' && typeof longitude === 'number' && !isNaN(latitude) && !isNaN(longitude)}
        <span class="location-picker__coord-value mono">
          <Icon name="checkCircle" size={14} />
          {latitude.toFixed(6)}, {longitude.toFixed(6)}
        </span>
      {:else}
        <span class="location-picker__coord-empty">
          Belum ada titik dipilih. Cari alamat atau klik pada peta.
        </span>
      {/if}
    </div>

    {#if statusMessage}
      <div class="location-picker__status-msg">
        {statusMessage}
      </div>
    {/if}
  </div>
</div>

<style>
  .location-picker {
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px;
  }

  .location-picker__toolbar {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .location-picker__search-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 320px;
  }

  .location-picker__search-box {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1;
  }

  :global(.location-picker__search-icon) {
    position: absolute;
    left: 10px;
    color: var(--muted);
    pointer-events: none;
  }

  .location-picker__search-input {
    width: 100%;
    padding-left: 34px;
    padding-right: 32px;
  }

  .location-picker__clear-btn {
    position: absolute;
    right: 8px;
    background: none;
    border: none;
    color: var(--muted);
    cursor: pointer;
    padding: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
  }
  .location-picker__clear-btn:hover {
    color: var(--text);
  }

  .location-picker__btn-search {
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  .location-picker__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .location-picker__action-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  .location-picker__results-card {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    max-height: 280px;
    overflow-y: auto;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow);
    z-index: 1000;
  }

  .location-picker__results-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--muted);
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
  }

  .location-picker__results-list {
    list-style: none;
    margin: 0;
    padding: 4px 0;
  }

  .location-picker__result-item {
    width: 100%;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 12px;
    border: none;
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: background var(--transition);
  }
  .location-picker__result-item:hover,
  .location-picker__result-item:focus {
    background: var(--surface-3);
    outline: none;
  }

  :global(.location-picker__result-icon) {
    color: var(--brand);
    flex-shrink: 0;
    margin-top: 2px;
  }

  .location-picker__result-text {
    flex: 1;
    min-width: 0;
  }

  .location-picker__result-title {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text);
    line-height: 1.4;
    word-break: break-word;
  }

  .location-picker__result-meta {
    font-size: 11px;
    color: var(--muted);
    margin-top: 2px;
  }

  .location-picker__loading-state,
  .location-picker__empty-state,
  .location-picker__error-state {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 12px;
    font-size: 12px;
  }

  .location-picker__loading-state {
    color: var(--muted);
  }

  .location-picker__error-state {
    color: var(--danger);
  }

  .location-picker__empty-state {
    color: var(--muted);
  }

  .location-picker__map-wrap {
    position: relative;
    width: 100%;
    border-radius: var(--radius-sm);
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .location-picker__map {
    width: 100%;
    height: 100%;
    z-index: 1;
  }

  .location-picker__hint-badge {
    position: absolute;
    bottom: 10px;
    left: 10px;
    z-index: 400;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 500;
    background: rgba(14, 23, 41, 0.82);
    color: #ffffff;
    border-radius: var(--radius-pill);
    pointer-events: none;
    box-shadow: var(--shadow-sm);
  }

  .location-picker__overlay-loading {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 400;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    font-size: 11px;
    font-weight: 500;
    background: var(--surface);
    color: var(--brand);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    box-shadow: var(--shadow-xs);
  }

  .location-picker__footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 4px;
    font-size: 12px;
  }

  .location-picker__coord-info {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .location-picker__coord-label {
    color: var(--muted);
    font-size: 11.5px;
  }

  .location-picker__coord-value {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--success);
    font-weight: 600;
  }

  .location-picker__coord-empty {
    color: var(--muted);
    font-style: italic;
  }

  .location-picker__status-msg {
    color: var(--info);
    font-size: 11.5px;
    font-weight: 500;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  /* Custom marker styling */
  :global(.simbmd-map-pin) {
    background: transparent;
    border: none;
  }

  :global(.pin-marker) {
    position: relative;
    width: 32px;
    height: 42px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  :global(.pin-body) {
    position: relative;
    width: 32px;
    height: 32px;
    background: var(--brand);
    color: var(--brand-contrast);
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.3);
    z-index: 2;
    transition: transform var(--transition);
  }

  :global(.pin-body svg) {
    transform: rotate(45deg);
    color: #ffffff;
  }

  :global(.pin-tip) {
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 4px;
    height: 4px;
    background: var(--brand-strong);
    border-radius: 50%;
    z-index: 1;
  }

  :global(.pin-pulse) {
    position: absolute;
    bottom: -2px;
    left: 50%;
    transform: translateX(-50%);
    width: 16px;
    height: 8px;
    background: rgba(29, 78, 216, 0.28);
    border-radius: 50%;
    z-index: 0;
  }

  :global(.simbmd-map-pin:hover .pin-body) {
    transform: rotate(-45deg) scale(1.08);
  }
</style>

import { config } from '$lib/config'
import { pesanSesi } from '$lib/sesi'
import { http, setAuthHooks } from '$lib/api/http'
import type { AuthUser, LoginRequest, LoginResponse, UserRole } from '$lib/types'

const readStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key) ?? sessionStorage.getItem(key)
  } catch {
    return null
  }
}

class AuthStore {
  user = $state<AuthUser | null>(null)
  accessToken = $state<string | null>(null)
  refreshToken = $state<string | null>(null)
  remember = $state(true)
  loading = $state(false)
  error = $state<string | null>(null)
  /** Ditampilkan di halaman masuk setelah server mengakhiri sesi. */
  alasanKeluar = $state<string | null>(null)
  ready = $state(false)

  get isAuthenticated(): boolean {
    return Boolean(this.accessToken && this.user)
  }

  get displayRole(): string {
    return this.user?.role ?? ''
  }

  hasRole(...roles: UserRole[]): boolean {
    if (!this.user) return false
    return roles.includes(this.user.role)
  }

  can(permission: string): boolean {
    return this.user?.permissions?.includes(permission) ?? false
  }

  /** Perbarui profil lokal setelah akun sendiri diubah dari halaman pengguna. */
  updateProfile(patch: Partial<Pick<AuthUser, 'nama' | 'nip' | 'username' | 'email' | 'skpdNama'>>): void {
    if (!this.user) return
    this.user = { ...this.user, ...patch }
    this.persist()
  }

  passwordDiganti(): void {
    if (!this.user) return
    this.user = { ...this.user, wajibGantiPassword: false }
    this.persist()
  }

  /** Pulihkan sesi dari penyimpanan lokal. */
  restore(): void {
    const token = readStorage(config.storageKeys.accessToken)
    const refresh = readStorage(config.storageKeys.refreshToken)
    const rawUser = readStorage(config.storageKeys.user)
    if (token) this.accessToken = token
    if (refresh) this.refreshToken = refresh
    if (rawUser) {
      try {
        this.user = JSON.parse(rawUser) as AuthUser
      } catch {
        this.user = null
      }
    }
  }

  private persist(): void {
    try {
      const store = this.remember ? localStorage : sessionStorage
      const other = this.remember ? sessionStorage : localStorage
      other.removeItem(config.storageKeys.accessToken)
      other.removeItem(config.storageKeys.refreshToken)
      other.removeItem(config.storageKeys.user)

      if (this.accessToken) store.setItem(config.storageKeys.accessToken, this.accessToken)
      else store.removeItem(config.storageKeys.accessToken)

      if (this.refreshToken) store.setItem(config.storageKeys.refreshToken, this.refreshToken)
      else store.removeItem(config.storageKeys.refreshToken)

      if (this.user) store.setItem(config.storageKeys.user, JSON.stringify(this.user))
      else store.removeItem(config.storageKeys.user)
    } catch {
      /* storage tidak tersedia (mode privat) */
    }
  }

  async login(request: LoginRequest): Promise<boolean> {
    this.loading = true
    this.error = null
    this.remember = request.remember ?? true
    try {
      const response = await http.post<LoginResponse>(config.auth.login, {
        username: request.username,
        password: request.password,
      }, { auth: false })

      this.accessToken = response.accessToken
      this.refreshToken = response.refreshToken ?? null
      this.user = response.user
      this.alasanKeluar = null
      this.persist()
      return true
    } catch (err) {
      const e = err as { status?: number; detail?: string; messageForUser?: string; message?: string }
      // 401 saat masuk berarti kredensial salah, bukan sesi yang berakhir.
      this.error = (e.status === 401 ? e.detail || 'Username atau password tidak sesuai.' : e.messageForUser)
        ?? e.message
        ?? 'Gagal masuk.'
      return false
    } finally {
      this.loading = false
    }
  }

  async refresh(): Promise<boolean> {
    if (!this.refreshToken) return false
    try {
      const response = await http.post<{ accessToken: string; refreshToken?: string }>(
        config.auth.refresh,
        { refreshToken: this.refreshToken },
        { auth: false },
      )
      if (!response?.accessToken) return false
      this.accessToken = response.accessToken
      if (response.refreshToken) this.refreshToken = response.refreshToken
      this.persist()
      return true
    } catch {
      return false
    }
  }

  /** Validasi token & muat profil terbaru saat aplikasi dibuka. */
  async bootstrap(): Promise<void> {
    this.restore()
    if (this.accessToken && !this.user) {
      try {
        this.user = await http.get<AuthUser>(config.auth.me)
      } catch {
        /* token tidak valid, biarkan guard mengarahkan ke login */
      }
    }
    this.ready = true
  }

  async logout(): Promise<void> {
    try {
      await http.post(config.auth.logout, {}, { auth: true, timeout: 4000 })
    } catch {
      /* logout tetap dilanjutkan walau backend tidak merespons */
    }
    this.clearSession()
  }

  akhiriSesi(code?: string): void {
    // Permintaan paralel bisa menyusul tanpa sesi; alasan pertama yang dipakai.
    if (this.accessToken) this.alasanKeluar = pesanSesi(code)
    this.clearSession()
  }

  clearSession(): void {
    this.user = null
    this.accessToken = null
    this.refreshToken = null
    try {
      for (const key of Object.values(config.storageKeys)) {
        localStorage.removeItem(key)
        sessionStorage.removeItem(key)
      }
    } catch {
      /* noop */
    }
  }
}

export const auth = new AuthStore()

setAuthHooks({
  getAccessToken: () => auth.accessToken,
  refresh: () => auth.refresh(),
  onUnauthorized: (code) => auth.akhiriSesi(code),
})

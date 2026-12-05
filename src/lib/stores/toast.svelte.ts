export type ToastKind = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: number
  kind: ToastKind
  title?: string
  message: string
  timeout: number
}

let seq = 0

class ToastStore {
  items = $state<ToastItem[]>([])

  push(kind: ToastKind, message: string, title?: string, timeout = 4200): number {
    const id = ++seq
    this.items.push({ id, kind, message, title, timeout })
    if (timeout > 0) {
      setTimeout(() => this.dismiss(id), timeout)
    }
    return id
  }

  success(message: string, title = 'Berhasil') {
    return this.push('success', message, title)
  }

  error(message: string, title = 'Gagal') {
    return this.push('error', message, title, 6000)
  }

  warning(message: string, title = 'Perhatian') {
    return this.push('warning', message, title, 5200)
  }

  info(message: string, title?: string) {
    return this.push('info', message, title)
  }

  dismiss(id: number) {
    this.items = this.items.filter((t) => t.id !== id)
  }
}

export const toast = new ToastStore()

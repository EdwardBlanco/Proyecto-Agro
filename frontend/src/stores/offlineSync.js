import { defineStore, getActivePinia } from 'pinia'

export const OFFLINE_QUEUE_KEY = 'agrogestion.offlineQueue.v1'
export const SIMULATED_OFFLINE_KEY = 'agrogestion.simulatedOffline.v1'
export const LAST_SYNCED_KEY = 'agrogestion.lastSyncedAt.v1'

function readQueueFromStorage() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeQueueToStorage(queue) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue))
  } catch {
    // Ignorar errores de almacenamiento
  }
}

function readSimulatedOffline() {
  try {
    return localStorage.getItem(SIMULATED_OFFLINE_KEY) === 'true'
  } catch {
    return false
  }
}

function readLastSyncedAt() {
  try {
    return localStorage.getItem(LAST_SYNCED_KEY) || null
  } catch {
    return null
  }
}

export function isOfflineActiveInStorage() {
  const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false
  return browserOffline || readSimulatedOffline()
}

let listenersBound = false

export const useOfflineSyncStore = defineStore('offlineSync', {
  state: () => ({
    offlineQueue: readQueueFromStorage(),
    isBrowserOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    simulatedOffline: readSimulatedOffline(),
    isSyncing: false,
    lastSyncedAt: readLastSyncedAt()
  }),
  getters: {
    effectiveOnline: (state) => state.isBrowserOnline && !state.simulatedOffline,
    pendingCount: (state) => state.offlineQueue.length
  },
  actions: {
    initNetworkListeners() {
      if (typeof window === 'undefined' || listenersBound) return
      listenersBound = true
      this.isBrowserOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true
      window.addEventListener('online', this.handleOnlineEvent)
      window.addEventListener('offline', this.handleOfflineEvent)
    },
    disposeNetworkListeners() {
      if (typeof window === 'undefined' || !listenersBound) return
      listenersBound = false
      window.removeEventListener('online', this.handleOnlineEvent)
      window.removeEventListener('offline', this.handleOfflineEvent)
    },
    handleOnlineEvent() {
      this.isBrowserOnline = true
    },
    handleOfflineEvent() {
      this.isBrowserOnline = false
    },
    setSimulatedOffline(value) {
      this.simulatedOffline = Boolean(value)
      try {
        localStorage.setItem(SIMULATED_OFFLINE_KEY, String(this.simulatedOffline))
      } catch {
        // Ignorar errores de almacenamiento
      }
    },
    toggleSimulatedOffline() {
      this.setSimulatedOffline(!this.simulatedOffline)
    },
    addToQueue(action) {
      const entry = {
        id: action?.id || `sync-${crypto.randomUUID?.() ?? Date.now()}`,
        timestamp: new Date().toISOString(),
        ...action
      }
      this.offlineQueue.push(entry)
      writeQueueToStorage(this.offlineQueue)
      return entry
    },
    clearQueue() {
      this.offlineQueue = []
      writeQueueToStorage(this.offlineQueue)
    },
    async syncQueue() {
      if (!this.effectiveOnline || this.isSyncing) return { synced: 0 }
      this.isSyncing = true
      try {
        const count = this.offlineQueue.length
        await new Promise((resolve) => setTimeout(resolve, 180))
        this.offlineQueue = []
        writeQueueToStorage(this.offlineQueue)
        this.lastSyncedAt = new Date().toISOString()
        try {
          localStorage.setItem(LAST_SYNCED_KEY, this.lastSyncedAt)
        } catch {
          // Ignorar errores de almacenamiento
        }
        return { synced: count }
      } finally {
        this.isSyncing = false
      }
    }
  }
})

/**
 * Registra una mutación en la cola offline local si el dispositivo está offline
 * o si el modo offline simulado está activo.
 */
export function enqueueOfflineChangeIfNeeded(action) {
  if (!isOfflineActiveInStorage()) return null
  if (getActivePinia()) {
    return useOfflineSyncStore().addToQueue(action)
  }
  const queue = readQueueFromStorage()
  const entry = {
    id: action?.id || `sync-${Date.now()}`,
    timestamp: new Date().toISOString(),
    ...action
  }
  queue.push(entry)
  writeQueueToStorage(queue)
  return entry
}

export default useOfflineSyncStore

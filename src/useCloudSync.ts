import { useCallback, useEffect, useRef, useState } from 'react'
import type { CloudUser } from './cloudStore'
import { todayISO, type FinanceData } from './domain'
import { isFirebaseConfigured } from './firebaseConfig'
import { applyRecurring } from './recurring'
import { parseData, saveLocalSnapshot } from './storage'
import { canonicalJson, isEmptyData } from './sync'

type Store = typeof import('./cloudStore')

export type SyncStatus = 'apagado' | 'conectando' | 'sincronizando' | 'sincronizado' | 'sin-conexion' | 'error'

export const SYNC_LABEL: Record<SyncStatus, string> = {
  apagado: '',
  conectando: 'Conectando…',
  sincronizando: 'Sincronizando…',
  sincronizado: 'Sincronizado',
  'sin-conexion': 'Sin conexión: se enviará al reconectar',
  error: 'Error al sincronizar',
}

const DEBOUNCE_MS = 800

interface Options {
  data: FinanceData
  setData: (data: FinanceData) => void
  notify: (text: string) => void
}

export interface CloudSync {
  configured: boolean
  /** false mientras Firebase decide si hay una sesión guardada. */
  ready: boolean
  user: CloudUser | null
  status: SyncStatus
  signIn: () => Promise<void>
  signOut: () => Promise<void>
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : ''
}

function describeSyncError(error: unknown): string {
  const code = errorCode(error)
  if (code === 'permission-denied') return 'La nube rechazó el acceso. Revisa las reglas de Firestore.'
  if (code === 'unavailable') return 'No hay conexión con la nube. Se reintentará sola.'
  return 'No pude sincronizar con la nube. Tus datos siguen guardados en este dispositivo.'
}

function describeAuthError(error: unknown): string | null {
  const code = errorCode(error)
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null
  if (code === 'auth/unauthorized-domain') return 'Este sitio no está autorizado en Firebase Authentication.'
  if (code === 'auth/network-request-failed') return 'No pude conectar. Revisa tu internet.'
  return 'No pude iniciar sesión con Google. Intenta de nuevo.'
}

/**
 * Sincroniza `data` con Firestore (users/{uid}/finance/data) mientras haya sesión.
 *
 * - Primera carga con sesión: si la nube ya tiene datos, reemplazan a los locales (los locales se
 *   guardan antes en una copia aparte); si no, se suben los locales.
 * - Después, cada cambio se envía con un retraso de ~800 ms y los cambios de otros dispositivos
 *   llegan en tiempo real.
 * - Si dos dispositivos editan a la vez, gana el último en guardar (se reemplaza todo el documento).
 */
export function useCloudSync({ data, setData, notify }: Options): CloudSync {
  const [store, setStore] = useState<Store | null>(null)
  const [user, setUser] = useState<CloudUser | null>(null)
  const [ready, setReady] = useState(!isFirebaseConfigured)
  const [status, setStatus] = useState<SyncStatus>(isFirebaseConfigured ? 'conectando' : 'apagado')
  const [loaded, setLoaded] = useState(false)
  const [retry, setRetry] = useState(0)

  const dataRef = useRef(data)
  const setDataRef = useRef(setData)
  const notifyRef = useRef(notify)
  const lastSynced = useRef<string | null>(null)
  const dirty = useRef(false)

  useEffect(() => {
    setDataRef.current = setData
    notifyRef.current = notify
  })

  // 1. Carga el SDK solo si hay credenciales y escucha la sesión.
  useEffect(() => {
    if (!isFirebaseConfigured) return
    let cancelled = false
    let stop = () => {}
    // Si Firebase tarda en responder (red lenta), se muestra el botón de entrar de todos modos.
    const fallback = window.setTimeout(() => setReady(true), 3000)
    import('./cloudStore')
      .then((mod) => {
        if (cancelled) return
        setStore(mod)
        stop = mod.watchUser((next) => {
          setUser(next)
          setReady(true)
        })
      })
      .catch(() => {
        if (cancelled) return
        setReady(true)
        setStatus('error')
        notifyRef.current('No pude cargar la sincronización. La app sigue funcionando en este dispositivo.')
      })
    return () => {
      cancelled = true
      window.clearTimeout(fallback)
      stop()
    }
  }, [])

  // 2. Al volver la conexión se reintenta lo pendiente.
  useEffect(() => {
    const onOnline = () => setRetry((value) => value + 1)
    const onOffline = () => setStatus((current) => (current === 'apagado' ? current : 'sin-conexion'))
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const uid = user?.uid ?? null

  // 3. Escucha el documento de la persona (tiempo real).
  useEffect(() => {
    setLoaded(false)
    lastSynced.current = null
    dirty.current = false
    if (!store || !uid) return
    setStatus(navigator.onLine ? 'conectando' : 'sin-conexion')

    let initialized = false
    const settled = () => (navigator.onLine ? 'sincronizado' : 'sin-conexion')

    const stop = store.watchCloudData(
      uid,
      (snap) => {
        const local = dataRef.current

        if (!snap.exists) {
          // Una caché vacía no prueba que la nube esté vacía: se espera al servidor.
          if (snap.fromCache) return
          if (initialized) return
          initialized = true
          if (isEmptyData(local)) {
            lastSynced.current = canonicalJson(local)
          } else {
            lastSynced.current = null
            notifyRef.current('Subiendo tus datos a la nube…')
          }
          setLoaded(true)
          setStatus(settled())
          return
        }

        // Eco de un cambio nuestro que el servidor aún no confirma.
        if (snap.hasPendingWrites) {
          setStatus('sincronizando')
          return
        }

        const remote = parseData(snap.data)
        if (!remote) {
          setStatus('error')
          notifyRef.current('Los datos de la nube no tienen el formato esperado. No los modifiqué.')
          return
        }

        const first = !initialized
        // Los primeros datos con internet deben venir del servidor, no de una caché vieja.
        if (first && snap.fromCache && navigator.onLine) return
        initialized = true

        const remoteKey = canonicalJson(remote)
        if (remoteKey === canonicalJson(local)) {
          lastSynced.current = remoteKey
          dirty.current = false
          setLoaded(true)
          setStatus(settled())
          return
        }

        // Documento vacío en la nube y datos en este dispositivo: se suben los locales.
        if (first && isEmptyData(remote) && !isEmptyData(local)) {
          lastSynced.current = null
          setLoaded(true)
          notifyRef.current('Subiendo tus datos a la nube…')
          return
        }

        // Hay cambios locales sin enviar: se envían y ganan sobre lo que llegó.
        if (!first && dirty.current) {
          setStatus('sincronizando')
          return
        }

        if (first && !isEmptyData(local)) saveLocalSnapshot(local)
        const incoming = first ? applyRecurring(remote, todayISO()).data : remote
        lastSynced.current = remoteKey
        dataRef.current = incoming
        setDataRef.current(incoming)
        setLoaded(true)
        setStatus(settled())
        notifyRef.current(first ? 'Datos cargados desde la nube.' : 'Se actualizó con cambios de otro dispositivo.')
      },
      (error) => {
        setStatus(errorCode(error) === 'unavailable' ? 'sin-conexion' : 'error')
        notifyRef.current(describeSyncError(error))
      },
    )
    return stop
  }, [store, uid])

  // 4. Envía los cambios locales con un pequeño retraso.
  useEffect(() => {
    dataRef.current = data
    if (!store || !uid || !loaded) return
    const key = canonicalJson(data)
    if (key === lastSynced.current) {
      dirty.current = false
      return
    }
    dirty.current = true
    setStatus(navigator.onLine ? 'sincronizando' : 'sin-conexion')
    const timer = window.setTimeout(() => {
      store
        .saveCloudData(uid, data)
        .then(() => {
          if (canonicalJson(dataRef.current) !== key) return
          lastSynced.current = key
          dirty.current = false
          setStatus('sincronizado')
        })
        .catch((error: unknown) => {
          setStatus(errorCode(error) === 'unavailable' ? 'sin-conexion' : 'error')
          notifyRef.current(describeSyncError(error))
        })
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [data, store, uid, loaded, retry])

  const signIn = useCallback(async () => {
    if (!isFirebaseConfigured) {
      notifyRef.current('La nube aún no está configurada. Pega tus credenciales de Firebase (ver .env.example).')
      return
    }
    try {
      const mod = store ?? (await import('./cloudStore'))
      await mod.signInWithGoogle()
    } catch (error) {
      const message = describeAuthError(error)
      if (message) notifyRef.current(message)
    }
  }, [store])

  const signOut = useCallback(async () => {
    try {
      await store?.signOutUser()
      notifyRef.current('Sesión cerrada. Tus datos siguen guardados en este dispositivo.')
    } catch {
      notifyRef.current('No pude cerrar la sesión. Intenta de nuevo.')
    }
  }, [store])

  return { configured: isFirebaseConfigured, ready, user, status: user ? status : 'apagado', signIn, signOut }
}

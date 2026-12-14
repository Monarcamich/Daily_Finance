import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db, googleProvider } from './firebase'
import type { FinanceData } from './domain'
import { toCloudPayload } from './sync'

// Operaciones con Firebase. Se carga bajo demanda desde useCloudSync para que
// quien no use la nube no descargue el SDK.

export interface CloudUser {
  uid: string
  email: string
}

export interface CloudSnapshot {
  exists: boolean
  /** true si el dato salió de la caché del dispositivo y el servidor aún no lo confirmó. */
  fromCache: boolean
  /** true si este mismo dispositivo tiene cambios por enviar. */
  hasPendingWrites: boolean
  data: unknown
}

function userDoc(uid: string) {
  return doc(db, 'users', uid, 'finance', 'data')
}

export function watchUser(callback: (user: CloudUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    callback(user ? { uid: user.uid, email: user.email ?? '' } : null)
  })
}

export async function signInWithGoogle(): Promise<void> {
  try {
    await signInWithPopup(auth, googleProvider)
  } catch (error) {
    const code = (error as { code?: string }).code
    // El navegador bloqueó la ventana (común en celulares): se usa redirección.
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider)
      return
    }
    throw error
  }
}

export function signOutUser(): Promise<void> {
  return signOut(auth)
}

export function watchCloudData(
  uid: string,
  onData: (snapshot: CloudSnapshot) => void,
  onError: (error: unknown) => void,
): () => void {
  return onSnapshot(
    userDoc(uid),
    { includeMetadataChanges: true },
    (snap) => {
      onData({
        exists: snap.exists(),
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
        data: snap.exists() ? (snap.data() as { data?: unknown }).data : undefined,
      })
    },
    onError,
  )
}

export function saveCloudData(uid: string, data: FinanceData): Promise<void> {
  return setDoc(userDoc(uid), { data: toCloudPayload(data), actualizado: serverTimestamp(), version: 2 })
}

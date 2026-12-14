// ─────────────────────────────────────────────────────────────────────────────
// CREDENCIALES DE FIREBASE  ←  AQUÍ van los datos de tu proyecto
// ─────────────────────────────────────────────────────────────────────────────
// Cómo se leen (de mayor a menor prioridad):
//   1. Variables VITE_FIREBASE_* (archivo .env.local o variables de GitHub Actions).
//   2. Los valores de abajo ("por defecto"), que son los del proyecto daily-finance-f22df.
//
// Para usar otro proyecto: copia .env.example a .env.local y cambia los valores,
// o reemplaza los textos por defecto de este archivo. Se obtienen en
// Firebase → Configuración del proyecto → Tus apps → app web.
//
// Estos valores identifican el proyecto, no son contraseñas, y es normal que viajen
// en el código de una app web. Lo que protege los datos son el inicio de sesión y las
// reglas de Firestore (firestore.rules). Además, en Authentication → Configuración →
// Dominios autorizados solo deben estar los sitios donde corre la app.
// ─────────────────────────────────────────────────────────────────────────────

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyBpv0_VLFzfJG8mYXPdja_nVXB0wbepxlY',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'daily-finance-f22df.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'daily-finance-f22df',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'daily-finance-f22df.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '101455951912',
  appId: env.VITE_FIREBASE_APP_ID || '1:101455951912:web:a9470d127734f48f899d1d',
}

/** Sin estos tres datos la nube se desactiva y la app sigue funcionando solo con este dispositivo. */
export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
)

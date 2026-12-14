// ─────────────────────────────────────────────────────────────────────────────
// CREDENCIALES DE FIREBASE  ←  AQUÍ se pegan los datos de tu proyecto
// ─────────────────────────────────────────────────────────────────────────────
// 1. Entra a https://console.firebase.google.com y crea un proyecto.
// 2. Authentication → Método de acceso → activa "Google".
//    Authentication → Configuración → Dominios autorizados → agrega tu dominio
//    (por ejemplo monarcamich.github.io). "localhost" ya viene autorizado.
// 3. Firestore Database → Crear base de datos, y pega las reglas de firestore.rules.
// 4. Configuración del proyecto → "Tus apps" → agrega una app web (</>) y copia los valores.
//
// Opción recomendada: copia .env.example a .env.local y pega los valores ahí
// (VITE_FIREBASE_API_KEY, etc.). .env.local no se sube a git.
// Opción rápida: reemplaza los textos vacíos ('') de abajo por tus valores.
//
// Nota: estos valores identifican tu proyecto, no son contraseñas. Lo que protege
// los datos son las reglas de Firestore y el inicio de sesión.
// ─────────────────────────────────────────────────────────────────────────────

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
}

/** Sin estos tres datos la nube se desactiva y la app sigue funcionando solo con este dispositivo. */
export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
)

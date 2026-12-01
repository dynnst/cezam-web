export const ADMIN_EMAIL = 'dynnst@gmail.com';

const GOOGLE_CLIENT_ID_STORAGE_KEY = 'cezam_web_google_client_id_v1';

// GitHub Pages veya Vite build sirasinda VITE_GOOGLE_CLIENT_ID degiskeninden okunur.
// Dilerseniz dogrudan asagidaki bos tirnak icine de Google OAuth Client ID'nizi yazabilirsiniz:
const EMBEDDED_GOOGLE_CLIENT_ID =
  '719409305041-fnt7c0difhg3vff4uneungnqjedpq0ak.apps.googleusercontent.com';

export function isAdminEmail(email: string): boolean {
  return email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function getGoogleClientId(): string {
  const fromEnv = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
  if (fromEnv) return fromEnv;

  if (EMBEDDED_GOOGLE_CLIENT_ID.trim()) {
    return EMBEDDED_GOOGLE_CLIENT_ID.trim();
  }

  try {
    return (localStorage.getItem(GOOGLE_CLIENT_ID_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveGoogleClientIdOverride(clientId: string): void {
  const clean = clientId.trim();
  if (!clean) {
    localStorage.removeItem(GOOGLE_CLIENT_ID_STORAGE_KEY);
  } else {
    localStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, clean);
  }
}

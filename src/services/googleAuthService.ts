export interface GoogleUserProfile {
  email: string;
  name: string;
  picture?: string;
}

interface GoogleCredentialResponse {
  credential?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill';
              width?: number | string;
              locale?: string;
            }
          ) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google script load failed')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Google Identity script yüklenemedi.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Geçersiz Google kimlik tokenı.');
  }
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const binary = atob(base64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const jsonText = new TextDecoder().decode(bytes);
  return JSON.parse(jsonText) as Record<string, unknown>;
}

export function parseAndVerifyGoogleIdToken(
  credential: string,
  expectedClientId: string
): GoogleUserProfile {
  const payload = decodeJwtPayload(credential);
  const aud = String(payload.aud ?? '');
  const iss = String(payload.iss ?? '');
  const exp = Number(payload.exp ?? 0);
  const emailVerified = Boolean(payload.email_verified);
  const email = String(payload.email ?? '').trim().toLowerCase();
  const name = String(payload.name ?? email).trim();
  const picture = payload.picture ? String(payload.picture) : undefined;

  if (aud !== expectedClientId) {
    throw new Error('Google Client ID eşleşmedi.');
  }
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    throw new Error('Geçersiz Google yayıncısı.');
  }
  if (!Number.isFinite(exp) || Date.now() / 1000 >= exp) {
    throw new Error('Google oturum süresi dolmuş.');
  }
  if (!email || !emailVerified) {
    throw new Error('Doğrulanmış bir Gmail / Google hesabı gereklidir.');
  }

  return { email, name, picture };
}

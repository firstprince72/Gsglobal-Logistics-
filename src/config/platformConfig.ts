export type TargetPlatform = 'web' | 'ios' | 'android';
export type AppEnvironment = 'development' | 'staging' | 'production';

export interface PlatformSettings {
  platform: TargetPlatform;
  environment: AppEnvironment;
  isStandalone: boolean;
  apiBaseUrl: string;
  enableNativeCameraCapture: boolean;
  enableClipboardPaste: boolean;
  enableOfflineQueue: boolean;
  appVersion: string;
}

export function detectTargetPlatform(): TargetPlatform {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'web';
}

export function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function getPublicPlatformConfig(): PlatformSettings {
  const platform = detectTargetPlatform();
  const isDev = import.meta.env.DEV;
  const environment: AppEnvironment = isDev
    ? 'development'
    : (import.meta.env.VITE_APP_ENV as AppEnvironment) || 'production';

  const apiBaseUrl =
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

  return {
    platform,
    environment,
    isStandalone: detectStandaloneMode(),
    apiBaseUrl,
    enableNativeCameraCapture: platform === 'ios' || platform === 'android',
    enableClipboardPaste: platform === 'web',
    enableOfflineQueue: true,
    appVersion: '2.0.0',
  };
}

export const CONFIG_MATRIX = [
  {
    key: 'VITE_API_BASE_URL',
    scope: 'Public (Client Bundle)',
    platforms: 'Web / iOS / Android',
    description: 'Origin API base URL (empty string for same-origin Cloud Run / Vercel proxy).',
    secret: false,
  },
  {
    key: 'VITE_APP_ENV',
    scope: 'Public (Client Bundle)',
    platforms: 'Web / iOS / Android',
    description: 'Environment tag (development | staging | production) for build channels.',
    secret: false,
  },
  {
    key: 'firebase-applet-config.json',
    scope: 'Public Client SDK',
    platforms: 'Web / iOS / Android',
    description: 'Scoped Firebase projectId, apiKey, and authDomain for Google Sign-In.',
    secret: false,
  },
  {
    key: 'GEMINI_API_KEY',
    scope: 'Server-Only Secret',
    platforms: 'Cloud Run / Express API',
    description: 'Google Gemini API key for Search-grounded Nigerian route intelligence.',
    secret: true,
  },
  {
    key: 'SQL_HOST / SQL_USER / SQL_PASSWORD / SQL_DB_NAME',
    scope: 'Server-Only Secret',
    platforms: 'Cloud SQL Auth Proxy',
    description: 'PostgreSQL connection credentials injected via Cloud Run / Secret Manager.',
    secret: true,
  },
  {
    key: 'SQL_ADMIN_USER / SQL_ADMIN_PASSWORD',
    scope: 'CI/CD Migration Secret',
    platforms: 'Drizzle Kit Migrations',
    description: 'Admin database credentials used exclusively during schema migration steps.',
    secret: true,
  },
  {
    key: 'TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER',
    scope: 'Server-Only Secret',
    platforms: 'Express API / Twilio REST',
    description: 'Twilio Messaging credentials for automated recipient SMS alerts on status updates.',
    secret: true,
  },
  {
    key: 'STATUS_WEBHOOK_URL / STATUS_WEBHOOK_SECRET',
    scope: 'Server-Only Secret',
    platforms: 'Express API / Webhooks',
    description: 'SSRF-validated outbound webhook URL and HMAC-SHA256 signing secret.',
    secret: true,
  },
] as const;

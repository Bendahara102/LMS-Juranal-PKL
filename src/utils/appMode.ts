export interface DemoGateOptions {
  isProd: boolean;
  enableDemoEnv?: string;
  supabaseConnected?: boolean;
  queryDemoParam?: string | null;
}

function parseExplicitFlag(value: string | undefined | null): boolean | null {
  if (value === undefined || value === null) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return null;
}

/**
 * Determines whether Demo/Preview scaffolding should be available on initial app mount
 * BEFORE any async Supabase health check resolves.
 *
 * Rules:
 * - Production builds (deployed via GitHub -> Vercel / Netlify / GitHub Pages / Cloud Run)
 *   automatically hide all Demo UI, dummy seed data, and role-switcher bypasses unless
 *   VITE_ENABLE_DEMO="true" is explicitly configured.
 * - Explicit VITE_ENABLE_DEMO="false" or query ?demo=0 always disables Demo mode.
 */
export function isInitialDemoAllowed(
  options: Omit<DemoGateOptions, 'supabaseConnected'>
): boolean {
  const queryFlag = parseExplicitFlag(options.queryDemoParam);
  if (queryFlag !== null) return queryFlag;

  const envFlag = parseExplicitFlag(options.enableDemoEnv);
  if (envFlag !== null) return envFlag;

  // Production / GitHub deployment build: hide demo completely by default
  if (options.isProd) return false;

  return true;
}

/**
 * Runtime Demo visibility gate.
 * Demo controls disappear automatically when:
 * 1. App runs as a production build (e.g., deployed from GitHub), OR
 * 2. Live Supabase database is connected, OR
 * 3. VITE_ENABLE_DEMO="false" (or ?demo=0) is set.
 */
export function resolveDemoEnabled(options: DemoGateOptions): boolean {
  const queryFlag = parseExplicitFlag(options.queryDemoParam);
  if (queryFlag === false) return false;

  const envFlag = parseExplicitFlag(options.enableDemoEnv);
  if (envFlag === false) return false;
  if (envFlag === true) return !options.supabaseConnected;

  if (options.isProd) return false;
  if (options.supabaseConnected) return false;

  return true;
}

export function getRuntimeDemoEnv(): {
  isProd: boolean;
  enableDemoEnv: string | undefined;
  queryDemoParam: string | null;
} {
  const isProd = Boolean(import.meta.env?.PROD);
  const enableDemoEnv = import.meta.env?.VITE_ENABLE_DEMO as string | undefined;
  const queryDemoParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('demo')
      : null;
  return { isProd, enableDemoEnv, queryDemoParam };
}

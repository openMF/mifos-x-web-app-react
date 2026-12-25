/**
 * Runtime environment configuration.
 *
 * Resolution order:
 *   1. Docker runtime  – window.__env (injected via envsubst in env.js)
 *   2. Vite build-time – import.meta.env.VITE_*
 *   3. Hard-coded defaults
 */

interface EnvWindow {
  __env?: Record<string, string>
}

function env(runtimeKey: string, viteKey: string, fallback: string): string {
  const runtime = (window as unknown as EnvWindow).__env?.[runtimeKey]
  // envsubst leaves "${VAR}" literally when the var is unset — treat that as empty
  if (runtime != null && !runtime.startsWith('${')) return runtime

  const vite = (import.meta.env as Record<string, string>)?.[viteKey]
  if (vite) return vite

  return fallback
}

/** A whole number above zero, otherwise the fallback. */
function positiveInteger(value: string, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

export const envConfig = {
  /** Base URL of the Fineract server (protocol + host + port) */
  apiUrl: env(
    'FINERACT_API_URL',
    'VITE_FINERACT_API_URL',
    'https://localhost:8443'
  ),

  /** API path prefix */
  apiProvider: env(
    'FINERACT_API_PROVIDER',
    'VITE_FINERACT_API_PROVIDER',
    '/fineract-provider'
  ),

  /** API version path */
  apiVersion: env('FINERACT_API_VERSION', 'VITE_FINERACT_API_VERSION', '/api'),

  /** Tenant identifier for multi-tenant setups */
  tenantId: env(
    'FINERACT_PLATFORM_TENANT_IDENTIFIER',
    'VITE_FINERACT_PLATFORM_TENANT_IDENTIFIER',
    'default'
  ),

  /**
   * More tenants to offer on the sign-in page, comma separated. Same variable
   * as the Angular web-app.
   */
  tenantIds: env(
    'FINERACT_PLATFORM_TENANTS_IDENTIFIER',
    'VITE_FINERACT_PLATFORM_TENANTS_IDENTIFIER',
    ''
  ),

  /** Whether OIDC authentication is enabled */
  oidcEnabled:
    env(
      'FINERACT_PLUGIN_OIDC_ENABLED',
      'VITE_FINERACT_PLUGIN_OIDC_ENABLED',
      'false'
    ).toLowerCase() === 'true',

  /** OIDC provider base URL */
  oidcBaseUrl: env(
    'FINERACT_PLUGIN_OIDC_BASE_URL',
    'VITE_FINERACT_PLUGIN_OIDC_BASE_URL',
    ''
  ),

  /** OIDC client ID */
  oidcClientId: env(
    'FINERACT_PLUGIN_OIDC_CLIENT_ID',
    'VITE_FINERACT_PLUGIN_OIDC_CLIENT_ID',
    ''
  ),

  /** Base URL of the Mifos security plugin's /authentication endpoints */
  oidcApiUrl: env(
    'FINERACT_PLUGIN_OIDC_API_URL',
    'VITE_FINERACT_PLUGIN_OIDC_API_URL',
    ''
  ),

  /** OIDC frontend URL */
  oidcFrontendUrl: env(
    'FINERACT_PLUGIN_OIDC_FRONTEND_URL',
    'VITE_FINERACT_PLUGIN_OIDC_FRONTEND_URL',
    ''
  ),

  /** Default UI language */
  defaultLanguage: env('MIFOS_DEFAULT_LANGUAGE', '', 'en-US'),

  /**
   * Master switch for the Copilot AI assistant. Off by default, so a
   * deployment opts in. Same variable name as the Angular web-app, so one
   * deployment's configuration serves both.
   */
  copilotEnabled:
    env(
      'MIFOS_ENABLE_COPILOT',
      'VITE_MIFOS_ENABLE_COPILOT',
      'false'
    ).toLowerCase() === 'true',

  /**
   * Base URL of the Copilot gateway (openMF/mcp-mifosx/gateway). Empty means
   * the Copilot is not configured and is not offered, even when switched on.
   * The literal value 'mock' serves recorded answers, for development and
   * demonstrations only.
   */
  copilotGatewayUrl: env(
    'MIFOS_COPILOT_MCP_BASE_URL',
    'VITE_MIFOS_COPILOT_MCP_BASE_URL',
    ''
  ),

  /**
   * Shortest password the sign-in page accepts before it lets the user
   * submit. Same variable and default of 8 as the Angular web-app.
   */
  minPasswordLength: positiveInteger(
    env('MIFOS_MIN_PASSWORD_LENGTH', 'VITE_MIFOS_MIN_PASSWORD_LENGTH', ''),
    8
  ),

  /**
   * Sign the user out after this many milliseconds without activity in any
   * tab; 0 turns it off. Same variable and 5 minute default as the Angular
   * web-app.
   */
  sessionIdleTimeout:
    Number(
      env(
        'MIFOS_SESSION_IDLE_TIMEOUT',
        'VITE_MIFOS_SESSION_IDLE_TIMEOUT',
        '300000'
      )
    ) || 0,
} as const

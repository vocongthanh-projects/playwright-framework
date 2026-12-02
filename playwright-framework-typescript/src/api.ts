import {
  test as base,
  request as playwrightRequest,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';
import { logger, redactLogText } from './logger';
import { step } from './step';

export interface ApiProxy {
  server: string;
  bypass?: string;
}

/** `false` forces direct connection; `undefined` resolves proxy from environment variables. */
export type ApiProxyOption = ApiProxy | false;

const DIRECT_PROXY_VALUES = new Set(['off', 'none', 'no', 'false']);

function firstNonEmpty(env: NodeJS.ProcessEnv, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

/**
 * Resolves proxy settings for Playwright `request.newContext()`, which does not
 * automatically inherit `HTTPS_PROXY` / `HTTP_PROXY` from the OS environment.
 * Precedence: explicit `option` -> `API_PROXY` -> `HTTPS_PROXY` -> `HTTP_PROXY`.
 */
export function resolveApiProxy(
  option?: ApiProxyOption,
  env: NodeJS.ProcessEnv = process.env,
): ApiProxy | undefined {
  if (option === false) return undefined;
  if (option) return option;

  const server = firstNonEmpty(
    env,
    'API_PROXY',
    'HTTPS_PROXY',
    'https_proxy',
    'HTTP_PROXY',
    'http_proxy',
  );
  if (!server || DIRECT_PROXY_VALUES.has(server.toLowerCase())) {
    return undefined;
  }

  const bypass = firstNonEmpty(env, 'API_NO_PROXY', 'NO_PROXY', 'no_proxy');
  return bypass ? { server, bypass } : { server };
}

export interface ApiRequestOptions {
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  data?: unknown;
  /** Set `false` when testing negative/non-2xx responses instead of throwing. */
  expectOk?: boolean;
}

/**
 * Reusable base class for consumer API seeding and verification clients.
 * Wraps every HTTP call in a Playwright `step`, logs redacted diagnostics,
 * and formats unexpected HTTP errors cleanly without leaking secrets.
 */
export abstract class BaseApiClient {
  protected readonly basePath: string = '';

  constructor(
    protected readonly request: APIRequestContext,
    protected readonly token?: string,
  ) {}

  protected url(endpoint = ''): string {
    return `${this.basePath}${endpoint}`;
  }

  protected authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      Accept: 'application/json',
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      ...extra,
    };
  }

  protected async send(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    endpoint: string,
    options: ApiRequestOptions = {},
  ): Promise<APIResponse> {
    const { headers, params, data, expectOk = true } = options;
    const target = this.url(endpoint);
    const label = `API ${method.toUpperCase()} ${target}`;

    return step(label, async () => {
      logger.debug(label, params ?? '');
      const response = await this.request[method](target, {
        headers: this.authHeaders(headers),
        params,
        data: data as never,
      });

      if (expectOk && !response.ok()) {
        const rawBody = await response.text();
        const snippet = redactLogText(rawBody.slice(0, 1_000));
        throw new Error(
          `${label} failed: ${response.status()} ${response.statusText()}\n${snippet}`,
        );
      }
      return response;
    });
  }

  protected async json<T>(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    endpoint: string,
    options?: ApiRequestOptions,
  ): Promise<T> {
    const response = await this.send(method, endpoint, options);
    return (await response.json()) as T;
  }
}

export type ApiClientConstructor<T extends BaseApiClient> = new (
  request: APIRequestContext,
  token?: string,
) => T;

export interface ApiFixtures {
  apiToken: string | undefined;
  apiContext: APIRequestContext;
  createClient: <T extends BaseApiClient>(ctor: ApiClientConstructor<T>) => T;
}

export interface ApiFixtureOptions {
  /** Required base URL for API requests (resolved fail-fast via `requireEnv`). */
  apiURL: string;
  /** Per-test bearer token resolver. */
  token?: () => Promise<string | undefined> | string | undefined;
  /**
   * Optional application origin (e.g. `BASE_URL`). When provided, sets `Origin`
   * and `Referer` headers automatically so CSRF-protected DELETE/POST endpoints succeed.
   */
  origin?: string;
  /** Dedicated API request timeout in ms (default: 60_000, decoupled from UI actionTimeout). */
  timeout?: number;
  /** Additional headers attached to every request in the context. */
  extraHeaders?: Record<string, string>;
  /** Explicit proxy configuration or `false` for direct connection. */
  proxy?: ApiProxyOption;
}

/**
 * Factory creating Playwright fixtures (`apiToken`, `apiContext`, `createClient`)
 * for consumer API seeding, teardown, and hybrid cross-system verification.
 */
export function createApiFixture(options: ApiFixtureOptions) {
  const resolveToken = options.token ?? (() => process.env.API_TOKEN || undefined);
  const timeout = options.timeout ?? 60_000;
  const normalizedOrigin = options.origin?.replace(/\/+$/, '');

  return base.extend<ApiFixtures>({
    // eslint-disable-next-line no-empty-pattern
    apiToken: async ({}, use) => {
      await use(await resolveToken());
    },

    apiContext: async ({ apiToken }, use) => {
      const context = await playwrightRequest.newContext({
        baseURL: options.apiURL,
        proxy: resolveApiProxy(options.proxy),
        timeout,
        extraHTTPHeaders: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(normalizedOrigin
            ? { Origin: normalizedOrigin, Referer: `${normalizedOrigin}/` }
            : {}),
          ...(options.extraHeaders ?? {}),
          ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
        },
      });
      await use(context);
      await context.dispose();
    },

    createClient: async ({ apiContext, apiToken }, use) => {
      await use(
        <T extends BaseApiClient>(Ctor: ApiClientConstructor<T>) => new Ctor(apiContext, apiToken),
      );
    },
  });
}

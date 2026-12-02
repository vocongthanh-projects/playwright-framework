import {
  test as mwTest,
  request as playwrightRequest,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';
import { step } from './base-screen.js';

export interface ApiProxy {
  server: string;
  bypass?: string;
}

export type ApiProxyOption = ApiProxy | false;

const DIRECT_PROXY_VALUES = new Set(['off', 'none', 'no', 'false']);
const SENSITIVE_KEY_VALUE_RE =
  /((?:authorization|bearer|password|passcode|secret|token|api[_-]?key|client[_-]?secret|cookie|set-cookie)\s*[:=]\s*)(?:Bearer\s+)?([^\s"',;}\]]+)/gi;
const BEARER_INLINE_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const CREDENTIAL_URI_RE = /\b([a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)([^@\s/]+)(@)/gi;

export function redactLogText(input: string): string {
  return input
    .replace(CREDENTIAL_URI_RE, '$1<redacted>$3')
    .replace(BEARER_INLINE_RE, 'Bearer <redacted>')
    .replace(SENSITIVE_KEY_VALUE_RE, '$1<redacted>');
}

function firstNonEmpty(env: NodeJS.ProcessEnv, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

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
  expectOk?: boolean;
}

/**
 * Reusable API client base for Hybrid Pattern B (`System A [API] -> Mobile App [UI] -> System A [API]`).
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
      const response = await this.request[method](target, {
        headers: this.authHeaders(headers),
        params,
        data: data as never,
      });

      if (expectOk && !response.ok()) {
        const rawBody = await response.text();
        throw new Error(
          `${label} failed: ${response.status()} ${response.statusText()}\n${redactLogText(rawBody.slice(0, 1_000))}`,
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
  apiURL: string;
  token?: () => Promise<string | undefined> | string | undefined;
  origin?: string;
  timeout?: number;
  extraHeaders?: Record<string, string>;
  proxy?: ApiProxyOption;
}

export function createApiFixture(options: ApiFixtureOptions) {
  const resolveToken = options.token ?? (() => process.env.API_TOKEN || undefined);
  const timeout = options.timeout ?? 60_000;
  const normalizedOrigin = options.origin?.replace(/\/+$/, '');

  return mwTest.extend<ApiFixtures>({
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

export interface PollOptions {
  timeout?: number;
  interval?: number;
  message?: string;
}

export async function pollUntil<T>(
  action: () => Promise<T>,
  predicate: (value: T) => boolean,
  { timeout = 30_000, interval = 1_000, message = 'Async condition not met' }: PollOptions = {},
): Promise<T> {
  return step(`poll: ${message}`, async () => {
    const deadline = Date.now() + timeout;
    let lastValue: T | undefined;
    while (Date.now() < deadline) {
      lastValue = await action();
      if (predicate(lastValue)) return lastValue;
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await new Promise((resolve) => setTimeout(resolve, Math.min(interval, remaining)));
    }
    throw new Error(`${message} within ${timeout}ms`);
  });
}

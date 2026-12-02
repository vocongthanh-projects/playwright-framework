import type { TestInfo } from '@playwright/test';
import { currentTestInfo } from './step';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_VALUE_RE =
  /((?:authorization|bearer|password|passcode|secret|token|api[_-]?key|client[_-]?secret|cookie|set-cookie)\s*[:=]\s*)(?:Bearer\s+)?([^\s"',;}\]]+)/gi;
const BEARER_INLINE_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const CREDENTIAL_URI_RE = /\b([a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)([^@\s/]+)(@)/gi;

/** Per-test buffered log lines keyed by `${testId}#${retry}` so retries start clean. */
const buffers = new Map<string, string[]>();

/**
 * Redacts credentials, bearer tokens, and secret key-value pairs before writing to
 * console or attaching `run.log` to Playwright HTML/JSON reports.
 */
export function redactLogText(input: string): string {
  return input
    .replace(CREDENTIAL_URI_RE, '$1<redacted>$3')
    .replace(BEARER_INLINE_RE, 'Bearer <redacted>')
    .replace(SENSITIVE_KEY_VALUE_RE, '$1<redacted>');
}

function threshold(): number {
  const configured = (process.env.LOG_LEVEL ?? 'info').toLowerCase() as LogLevel;
  return LEVEL_ORDER[configured] ?? LEVEL_ORDER.info;
}

function bufferKey(info: TestInfo): string {
  return `${info.testId}#${info.retry}`;
}

function formatMeta(value: unknown): string {
  if (typeof value === 'string') return redactLogText(value);
  if (value instanceof Error) return redactLogText(`${value.name}: ${value.message}`);
  try {
    return redactLogText(JSON.stringify(value));
  } catch {
    return redactLogText(String(value));
  }
}

function write(level: LogLevel, message: string, ...meta: unknown[]): void {
  if (LEVEL_ORDER[level] < threshold()) return;

  const stamp = new Date().toISOString();
  const worker = process.env.TEST_WORKER_INDEX;
  const tail = meta.length > 0 ? ` ${meta.map(formatMeta).join(' ')}` : '';
  const line =
    `[${stamp}] [${level.toUpperCase()}]` +
    (worker === undefined ? '' : ` [w${worker}]`) +
    ` ${redactLogText(message)}${tail}`;

  const info = currentTestInfo();
  if (info) {
    const key = bufferKey(info);
    const existing = buffers.get(key);
    if (existing) existing.push(line);
    else buffers.set(key, [line]);
  }

  console[level === 'debug' ? 'log' : level](line);
}

/**
 * Worker-safe, secret-redacted logger that writes to console and buffers per-test
 * lines for automatic `run.log` attachment on teardown.
 */
export const logger = {
  debug: (message: string, ...meta: unknown[]): void => write('debug', message, ...meta),
  info: (message: string, ...meta: unknown[]): void => write('info', message, ...meta),
  warn: (message: string, ...meta: unknown[]): void => write('warn', message, ...meta),
  error: (message: string, ...meta: unknown[]): void => write('error', message, ...meta),
};

export async function attachLog(info: TestInfo): Promise<void> {
  const key = bufferKey(info);
  const lines = buffers.get(key);
  buffers.delete(key);
  if (!lines || lines.length === 0) return;

  await info.attach('run.log', {
    body: Buffer.from(`${lines.join('\n')}\n`, 'utf-8'),
    contentType: 'text/plain',
  });
}

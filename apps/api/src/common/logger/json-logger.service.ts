import { Injectable, LoggerService } from '@nestjs/common';
import { getCorrelationId } from '../middleware/correlation-id.middleware';

type LogLevel = 'debug' | 'log' | 'warn' | 'error' | 'verbose';

/**
 * Keys that may contain PII or secrets (NFR-SEC-02, AGENTS.md Section 4).
 * Never emit raw values for these keys in structured logs.
 */
const REDACTED_KEYS = new Set([
  'email',
  'rollnumber',
  'roll_number',
  'cgpa',
  'currentcgpa',
  'current_cgpa',
  'token',
  'refreshtoken',
  'refresh_token',
  'accesstoken',
  'access_token',
  'password',
  'authorization',
  'cookie',
  'set-cookie',
]);

export function redactPii(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactPii(item, depth + 1));
  }
  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = redactPii(val, depth + 1);
      }
    }
    return sanitized;
  }
  return value;
}

@Injectable()
export class JsonLoggerService implements LoggerService {
  private emit(level: LogLevel, message: unknown, contextOrMeta?: string | Record<string, unknown>): void {
    const correlationId = getCorrelationId() ?? null;
    const isMetaObject = typeof contextOrMeta === 'object' && contextOrMeta !== null;
    const context = typeof contextOrMeta === 'string' ? contextOrMeta : undefined;

    const payload: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level: level === 'log' ? 'info' : level,
      service: 'gradagora-api',
      correlation_id: correlationId,
      ...(context ? { context } : {}),
      message: typeof message === 'string' ? message : redactPii(message),
      ...(isMetaObject ? (redactPii(contextOrMeta) as Record<string, unknown>) : {}),
    };

    const line = JSON.stringify(payload);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  log(message: unknown, context?: string | Record<string, unknown>): void {
    this.emit('log', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    const meta: Record<string, unknown> = {};
    if (context) {
      meta.context = context;
    }
    if (trace) {
      meta.trace = trace;
    }
    this.emit('error', message, meta);
  }

  warn(message: unknown, context?: string | Record<string, unknown>): void {
    this.emit('warn', message, context);
  }

  debug(message: unknown, context?: string | Record<string, unknown>): void {
    this.emit('debug', message, context);
  }

  verbose(message: unknown, context?: string | Record<string, unknown>): void {
    this.emit('verbose', message, context);
  }
}

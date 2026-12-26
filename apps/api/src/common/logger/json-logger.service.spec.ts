import { JsonLoggerService, redactPii } from './json-logger.service';
import { requestContextStorage } from '../middleware/correlation-id.middleware';

describe('JsonLoggerService', () => {
  it('redacts sensitive PII and token keys recursively', () => {
    const input = {
      userId: 'u-123',
      email: 'student@university.edu',
      nested: {
        roll_number: '2027CSE001',
        current_cgpa: 9.12,
        refreshToken: 'secret-token',
        safeField: 'hello',
      },
    };

    expect(redactPii(input)).toEqual({
      userId: 'u-123',
      email: '[REDACTED]',
      nested: {
        roll_number: '[REDACTED]',
        current_cgpa: '[REDACTED]',
        refreshToken: '[REDACTED]',
        safeField: 'hello',
      },
    });
  });

  it('emits structured JSON with correlation_id from AsyncLocalStorage', () => {
    const logger = new JsonLoggerService();
    const writeSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);

    requestContextStorage.run({ correlationId: 'req_test_123' }, () => {
      logger.log('Request processed', { email: 'hidden@university.edu', status: 200 });
    });

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const written = String(writeSpy.mock.calls[0]?.[0] ?? '').trim();
    const parsed = JSON.parse(written) as Record<string, unknown>;

    expect(parsed.level).toBe('info');
    expect(parsed.correlation_id).toBe('req_test_123');
    expect(parsed.email).toBe('[REDACTED]');
    expect(parsed.status).toBe(200);
    expect(parsed.message).toBe('Request processed');

    writeSpy.mockRestore();
  });
});

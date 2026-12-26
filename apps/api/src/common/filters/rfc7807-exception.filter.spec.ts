import { ArgumentsHost, ForbiddenException } from '@nestjs/common';
import { ZodError, z } from 'zod';
import { JsonLoggerService } from '../logger/json-logger.service';
import { Rfc7807ExceptionFilter } from './rfc7807-exception.filter';

function createMockHost(correlationId = 'req_abc_123') {
  const status = jest.fn().mockReturnThis();
  const json = jest.fn().mockReturnThis();
  const setHeader = jest.fn();
  const header = jest.fn().mockReturnValue(undefined);

  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status, json, setHeader }),
      getRequest: () => ({
        correlationId,
        method: 'GET',
        path: '/api/v1/drives',
        header,
      }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json, setHeader };
}

describe('Rfc7807ExceptionFilter', () => {
  const logger = new JsonLoggerService();
  const filter = new Rfc7807ExceptionFilter(logger);

  it('formats HttpException as RFC 7807 JSON with correlationId', () => {
    const { host, status, json, setHeader } = createMockHost('req_forbidden_1');
    filter.catch(new ForbiddenException('CGPA requirement (7.50) not met'), host);

    expect(setHeader).toHaveBeenCalledWith('x-correlation-id', 'req_forbidden_1');
    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith({
      statusCode: 403,
      error: 'FORBIDDEN',
      message: 'CGPA requirement (7.50) not met',
      correlationId: 'req_forbidden_1',
    });
  });

  it('formats ZodError as 400 VALIDATION_ERROR', () => {
    const { host, status, json } = createMockHost('req_zod_1');
    const schema = z.object({ roundNumber: z.number().int().positive() });
    let zodErr: ZodError | undefined;
    try {
      schema.parse({ roundNumber: -1 });
    } catch (e) {
      zodErr = e as ZodError;
    }

    filter.catch(zodErr, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        correlationId: 'req_zod_1',
      }),
    );
  });

  it('hides internal details on unhandled Error', () => {
    const { host, status, json } = createMockHost('req_500_1');
    const stderrSpy = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);

    filter.catch(new Error('sensitive db password leak'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      correlationId: 'req_500_1',
    });

    stderrSpy.mockRestore();
  });
});

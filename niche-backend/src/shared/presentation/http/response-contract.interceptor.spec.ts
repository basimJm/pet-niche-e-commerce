import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { z } from 'zod';
import { ApiData, errorBodyProblem } from '../../swagger/api-data.js';
import { ResponseContractInterceptor } from './response-contract.interceptor.js';

class Sample {
  @ApiData(z.strictObject({ id: z.string() }))
  typed(this: void) {}

  untyped(this: void) {}
}

const typed = Sample.prototype.typed;
const untyped = Sample.prototype.untyped;

const run = (handler: () => void, body: unknown, env = 'test', status = 200) => {
  const interceptor = new ResponseContractInterceptor({ get: () => env } as never, new Reflector());
  const context = {
    getType: () => 'http',
    getClass: () => Sample,
    getHandler: () => handler,
    switchToHttp: () => ({ getResponse: () => ({ statusCode: status }) }),
  } as unknown as ExecutionContext;
  return lastValueFrom(interceptor.intercept(context, { handle: () => of(body) } as CallHandler));
};
const envelope = (data: unknown) => ({ success: true, data, meta: {}, message: '' });

describe('ResponseContractInterceptor', () => {
  it('passes a response that matches the declared schema', async () => {
    const body = envelope({ id: 'a' });
    await expect(run(typed, body)).resolves.toBe(body);
  });

  it('rejects a field the schema does not list (a leak), a wrong type, a wrong status and a missing schema', async () => {
    await expect(run(typed, envelope({ id: 'a', supplierCost: 5 }))).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(run(typed, envelope({ id: 1 }))).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(run(typed, envelope({ id: 'a' }), 'test', 201)).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(run(untyped, envelope({}))).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });

  it('does nothing outside test runs', async () => {
    const body = envelope({ id: 1 });
    await expect(run(typed, body, 'production')).resolves.toBe(body);
  });
});

describe('errorBodyProblem', () => {
  const body = { success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'x', details: [{ field: 'a', rule: 'b', message: 'c' }] }, requestId: 'r1' };

  it('accepts the documented error body and rejects deviations', () => {
    expect(errorBodyProblem(body)).toBeNull();
    expect(errorBodyProblem({ ...body, stack: 'secret' })).not.toBeNull();
    expect(errorBodyProblem({ ...body, error: { ...body.error, code: 'MADE_UP' } })).not.toBeNull();
    expect(errorBodyProblem({ ...body, requestId: undefined })).not.toBeNull();
  });
});

import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiResponse, type OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import { ErrorResponse } from './common-schemas.js';

export const RESPONSE_CONTRACT = 'niche:response-contract';

export interface ResponseContract {
  status: number;
  data: z.ZodType;
  meta: z.ZodType;
}

type SchemaObject = NonNullable<OpenAPIObject['components']>['schemas'] extends Record<string, infer S> | undefined ? S : never;

const REF_PREFIX = '#/components/schemas/';
const MAX_SAFE = Number.MAX_SAFE_INTEGER;

type Json = Record<string, unknown>;

/** Removes noise zod adds that has no value for API readers (date regexes, safe-integer bounds). */
function tidy(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(tidy);
  if (node === null || typeof node !== 'object') return node;
  const out: Json = {};
  const source = node as Json;
  for (const [key, value] of Object.entries(source)) {
    if (key === 'pattern' && typeof source.format === 'string') continue;
    if ((key === 'minimum' && value === -MAX_SAFE) || (key === 'maximum' && value === MAX_SAFE)) continue;
    if (key === '$id') continue;
    out[key] = tidy(value);
  }
  return out;
}

function convert(schema: z.ZodType): Json {
  const json = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'output',
    unrepresentable: 'any',
  }) as Json;
  const { definitions: _definitions, ...rest } = json;
  return JSON.parse(JSON.stringify(tidy(rest)).replaceAll('#/definitions/', REF_PREFIX)) as Json;
}

/** Every named schema (`.meta({ id })`), ready to merge into `components.schemas`. */
export function registeredSchemas(): Record<string, SchemaObject> {
  const { schemas } = z.toJSONSchema(z.globalRegistry, { target: 'openapi-3.0', io: 'output', unrepresentable: 'any', uri: (id: string) => `${REF_PREFIX}${id}` }) as { schemas: Json };
  return tidy(schemas) as Record<string, SchemaObject>;
}

/** The shared success envelope around a data schema. */
export const envelope = (data: z.ZodType, meta: z.ZodType) =>
  z.strictObject({ success: z.literal(true), data, meta, message: z.string() });

const emptyMeta = z.strictObject({});

/**
 * Declares what a successful response of this operation contains. The schema feeds the OpenAPI
 * document and, in test runs, every real response is checked against it (unknown fields fail).
 */
export function ApiData(data: z.ZodType, options: { status?: number; meta?: z.ZodType; description?: string } = {}) {
  const status = options.status ?? 200;
  const contract: ResponseContract = { status, data, meta: options.meta ?? emptyMeta };
  return applyDecorators(
    SetMetadata(RESPONSE_CONTRACT, contract),
    ApiResponse({ status, description: options.description ?? 'Success', schema: convert(envelope(contract.data, contract.meta)) }),
  );
}

/** Adds the shared error body as the `default` response of every operation that has no explicit one. */
export function errorResponses(paths: OpenAPIObject['paths']): OpenAPIObject['paths'] {
  const methods = ['get', 'post', 'put', 'patch', 'delete'];
  return Object.fromEntries(
    Object.entries(paths).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(item).map(([key, operation]) => {
          if (!methods.includes(key) || typeof operation !== 'object' || operation === null) return [key, operation];
          const responses = (operation as { responses?: Record<string, unknown> }).responses ?? {};
          return [
            key,
            {
              ...operation,
              responses: {
                ...responses,
                default: { description: 'Error. The code and message are in the error body.', content: { 'application/json': { schema: { $ref: `${REF_PREFIX}ErrorResponse` } } } },
              },
            },
          ];
        }),
      ),
    ]),
  );
}

/** Checks a real error body against the shared error schema; returns the problem or null. */
export function errorBodyProblem(body: unknown): string | null {
  const result = ErrorResponse.safeParse(body);
  return result.success ? null : JSON.stringify(result.error.issues.slice(0, 5));
}

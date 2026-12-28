import { readdirSync, readFileSync } from 'node:fs';
import { ERROR_CODES } from './shared/domain/error-codes.js';
import { envSchema } from './shared/config/env.schema.js';

/** Backend-local files (.env.example, generated OpenAPI and Postman). */
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
/** Repository-level docs live in ../docs relative to the backend folder. */
const readRepoDoc = (path: string) => readFileSync(new URL(`../../docs/${path}`, import.meta.url), 'utf8');
/** All Markdown files of the API guide (docs/api, including the customer and admin folders) as one text. */
const readApiDocs = (dir = 'api'): string =>
  readdirSync(new URL(`../../docs/${dir}`, import.meta.url), { withFileTypes: true })
    .map((entry) => (entry.isDirectory() ? readApiDocs(`${dir}/${entry.name}`) : entry.name.endsWith('.md') ? readRepoDoc(`${dir}/${entry.name}`) : ''))
    .join('\n');

describe('documentation stays in sync', () => {
  it('lists every error code in docs/api/errors.md', () => {
    const doc = readRepoDoc('api/errors.md');
    for (const code of ERROR_CODES) {
      expect(doc, code).toContain(`| \`${code}\` |`);
    }
  });

  it('lists every environment variable in .env.example', () => {
    const example = read('.env.example');
    for (const key of Object.keys(envSchema.shape)) {
      expect(example, key).toMatch(new RegExp(`^(# )?${key}=`, 'm'));
    }
  });

  describe.each(['admin', 'customer'])('%s Postman collection', (audience) => {
    interface PostmanNode {
      item?: PostmanNode[];
      request?: { method: string; url: { path: string[] } };
    }
    const collect = (nodes: PostmanNode[]): string[] =>
      nodes.flatMap((n) =>
        n.item ? collect(n.item) : n.request ? [`${n.request.method} /${n.request.url.path.map((p) => (p.startsWith(':') ? '{}' : p)).join('/')}`] : [],
      );

    it('has a request for every documented endpoint', () => {
      const spec = JSON.parse(read(`docs/openapi/${audience}.json`)) as { paths: Record<string, Record<string, unknown>> };
      const documented = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.keys(methods).map((method) => `${method.toUpperCase()} ${path.replace(/\{[^}]+\}/g, '{}')}`),
      );
      const collection = JSON.parse(read(`docs/postman/${audience}.postman_collection.json`)) as { item: PostmanNode[] };
      const requests = new Set(collect(collection.item));
      expect(documented.filter((endpoint) => !requests.has(endpoint))).toEqual([]);
    });

    it('declares a typed response schema for every operation', () => {
      interface Operation {
        responses: Record<string, { content?: { 'application/json'?: { schema?: { properties?: { data?: unknown } } } } }>;
      }
      const spec = JSON.parse(read(`docs/openapi/${audience}.json`)) as { paths: Record<string, Record<string, Operation>> };
      const untyped = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.entries(methods).flatMap(([method, operation]) => {
          const success = Object.entries(operation.responses).filter(([status]) => status.startsWith('2'));
          const typed = success.some(([, response]) => response.content?.['application/json']?.schema?.properties?.data !== undefined);
          return typed ? [] : [`${method.toUpperCase()} ${path}`];
        }),
      );
      expect(untyped).toEqual([]);
    });

    it('declares a typed path parameter for every path template variable', () => {
      interface Operation {
        parameters?: { name: string; in: string; schema?: unknown }[];
      }
      const spec = JSON.parse(read(`docs/openapi/${audience}.json`)) as { paths: Record<string, Record<string, Operation>> };
      const undeclared = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.entries(methods).flatMap(([method, operation]) =>
          [...path.matchAll(/\{(\w+)\}/g)].flatMap(([, name]) =>
            operation.parameters?.some((p) => p.in === 'path' && p.name === name && p.schema !== undefined) ? [] : [`${method.toUpperCase()} ${path} {${name}}`],
          ),
        ),
      );
      expect(undeclared).toEqual([]);
    });

    if (audience === 'customer') {
      it('never lets supplier, cost or internal fields into a customer response schema', () => {
        const forbidden = new Set(['supplierCost', 'supplierId', 'supplier', 'suppliers', 'supplierName', 'supplierPhone', 'cost', 'costPrice', 'margin', 'profit', 'fulfill', 'fulfillment', 'notes', 'tags', 'blockReason', 'deliveryCost', 'unownedSince']);
        interface Schema {
          $ref?: string;
          properties?: Record<string, Schema>;
          items?: Schema;
          allOf?: Schema[];
          oneOf?: Schema[];
          anyOf?: Schema[];
          additionalProperties?: Schema | boolean;
        }
        const spec = JSON.parse(read('docs/openapi/customer.json')) as {
          paths: Record<string, Record<string, { responses: Record<string, { content?: { 'application/json'?: { schema?: Schema } } }> }>>;
          components: { schemas: Record<string, Schema> };
        };
        const found: string[] = [];
        const walk = (schema: Schema | boolean | undefined, where: string, seen: Set<string>): void => {
          if (!schema || typeof schema === 'boolean') return;
          if (schema.$ref) {
            const name = schema.$ref.split('/').pop()!;
            if (seen.has(name)) return;
            walk(spec.components.schemas[name], where, new Set(seen).add(name));
            return;
          }
          for (const [key, child] of Object.entries(schema.properties ?? {})) {
            if (forbidden.has(key)) found.push(`${where} -> ${key}`);
            walk(child, where, seen);
          }
          walk(schema.items, where, seen);
          walk(schema.additionalProperties, where, seen);
          for (const part of [...(schema.allOf ?? []), ...(schema.oneOf ?? []), ...(schema.anyOf ?? [])]) walk(part, where, seen);
        };
        for (const [path, methods] of Object.entries(spec.paths)) {
          for (const [method, operation] of Object.entries(methods)) {
            for (const response of Object.values(operation.responses)) walk(response.content?.['application/json']?.schema, `${method.toUpperCase()} ${path}`, new Set());
          }
        }
        expect(found).toEqual([]);
      });
    }

    it('documents the shared error body on every operation', () => {
      const spec = JSON.parse(read(`docs/openapi/${audience}.json`)) as { paths: Record<string, Record<string, { responses: Record<string, { content?: { 'application/json'?: { schema?: { $ref?: string } } } }> }>> };
      const without = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.entries(methods).flatMap(([method, operation]) =>
          operation.responses.default?.content?.['application/json']?.schema?.$ref === '#/components/schemas/ErrorResponse' ? [] : [`${method.toUpperCase()} ${path}`],
        ),
      );
      expect(without).toEqual([]);
    });

    it('describes every endpoint path in docs/api', () => {
      const spec = JSON.parse(read(`docs/openapi/${audience}.json`)) as { paths: Record<string, unknown> };
      const guide = readApiDocs().replace(/:\w+/g, '{}').replace(/\{\w+\}/g, '{}');
      const missing = Object.keys(spec.paths).filter((path) => !guide.includes(path.replace(/^\/api\/v1(?=\/(admin|customer))/, '').replace(/\{[^}]+\}/g, '{}')));
      expect(missing).toEqual([]);
    });
  });
});

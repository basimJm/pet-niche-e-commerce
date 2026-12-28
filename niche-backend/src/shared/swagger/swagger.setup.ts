import type { INestApplication, Type } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { AdminApiModule } from '../../admin/admin-api.module.js';
import { CustomerApiModule } from '../../customer/customer-api.module.js';
import { errorResponses, registeredSchemas } from './api-data.js';
import { AppConfig } from '../config/app-config.module.js';
import { SharedApiModule } from '../api/shared-api.module.js';

export const SWAGGER_PATHS = { customer: 'docs/customer', admin: 'docs/admin' } as const;

/** The module itself plus every module it imports, transitively: swagger `include` is not recursive. */
export function collectModules(app: INestApplication, root: Type<unknown>): Type<unknown>[] {
  const container = app.get(ModulesContainer);
  const found = new Set<Type<unknown>>();
  const visit = (type: Type<unknown>) => {
    if (found.has(type)) return;
    found.add(type);
    const module = [...container.values()].find((m) => m.metatype === type);
    for (const imported of module?.imports ?? []) {
      if (imported.metatype) visit(imported.metatype as Type<unknown>);
    }
  };
  visit(root);
  return [...found];
}

/** Builds the two separate OpenAPI documents: customer and admin. */
export function buildSwaggerDocuments(
  app: INestApplication,
  brandName: string,
): { customer: OpenAPIObject; admin: OpenAPIObject } {
  const base = (title: string, description: string) =>
    new DocumentBuilder()
      .setTitle(`${brandName} ${title}`)
      .setDescription(description)
      .setVersion('1')
      .addBearerAuth()
      .addCookieAuth('refresh_token', { type: 'apiKey', in: 'cookie' })
      .addGlobalParameters({
        name: 'Accept-Language',
        in: 'header',
        required: false,
        schema: { type: 'string', enum: ['ar', 'en'] },
      })
      .build();

  const withSchemas = (doc: OpenAPIObject): OpenAPIObject => ({
    ...doc,
    paths: errorResponses(doc.paths),
    components: { ...doc.components, schemas: { ...doc.components?.schemas, ...registeredSchemas() } },
  });

  return {
    customer: withSchemas(SwaggerModule.createDocument(
      app,
      base('Customer API', 'Public storefront API. Prefix: /api/v1/customer'),
      { include: [...collectModules(app, CustomerApiModule), ...collectModules(app, SharedApiModule)] },
    )),
    admin: withSchemas(SwaggerModule.createDocument(
      app,
      base('Admin API', 'Admin panel API. Prefix: /api/v1/admin'),
      { include: [...collectModules(app, AdminApiModule), ...collectModules(app, SharedApiModule)] },
    )),
  };
}

export function setupSwagger(app: INestApplication): void {
  const config = app.get(AppConfig);
  if (!config.get('SWAGGER_ENABLED')) return;
  const docs = buildSwaggerDocuments(app, config.get('BRAND_NAME_EN'));
  SwaggerModule.setup(SWAGGER_PATHS.customer, app, docs.customer, {
    jsonDocumentUrl: `${SWAGGER_PATHS.customer}.json`,
  });
  SwaggerModule.setup(SWAGGER_PATHS.admin, app, docs.admin, {
    jsonDocumentUrl: `${SWAGGER_PATHS.admin}.json`,
  });
}

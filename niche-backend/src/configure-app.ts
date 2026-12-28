import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { API_PREFIX } from './shared/api-prefix.js';
import { AppConfig } from './shared/config/app-config.module.js';
import { clientIpMiddleware } from './shared/presentation/http/client-ip.middleware.js';
import { requestContextMiddleware } from './shared/presentation/http/request-context.middleware.js';
import { setupSwagger } from './shared/swagger/swagger.setup.js';

export { API_PREFIX };

/** Applies HTTP-level setup shared by the real server and the e2e tests. */
export function configureApp(app: INestApplication): void {
  const express = app as NestExpressApplication;
  const config = app.get(AppConfig);

  express.set('trust proxy', config.get('TRUST_PROXY'));
  express.use(clientIpMiddleware(config.get('TRUSTED_PROXY_MODE'), config.get('TRUSTED_PROXY_CIDRS')));
  // Must be first so every later middleware, log line and error sees the request id.
  express.use(requestContextMiddleware(config.get('DEFAULT_LANGUAGE')));
  express.use(helmet());
  express.use(cookieParser());
  express.useBodyParser('json', { limit: config.get('BODY_LIMIT') });
  express.useBodyParser('urlencoded', { limit: config.get('BODY_LIMIT'), extended: true });

  const origins = config.get('CORS_ORIGINS');
  express.enableCors({
    origin: origins,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After'],
  });

  express.setGlobalPrefix(API_PREFIX);
  express.enableShutdownHooks();
  if (config.get('STORAGE_DRIVER') === 'local') {
    const prefix = new URL(config.get('MEDIA_PUBLIC_BASE_URL')).pathname.replace(/\/+$/, '');
    // Helmet's same-origin resource policy would stop the frontends (another origin) from displaying local images.
    express.useStaticAssets(resolve(config.get('STORAGE_LOCAL_DIR')), {
      prefix,
      setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    });
  }
  setupSwagger(app);
}

// Generates docs/openapi/*.json and docs/postman/* from the live Nest app.
// Usage: npm run docs:generate   (needs MongoDB and Redis running, see README)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/configure-app.js';
import { buildSwaggerDocuments } from '../dist/shared/swagger/swagger.setup.js';
import { AppConfig } from '../dist/shared/config/app-config.module.js';

const require = createRequire(import.meta.url);
const Converter = require('openapi-to-postmanv2');

// Requests whose response carries tokens: the script stores them in the environment.
const TOKEN_SAVERS = {
  customer: { match: /\/customer\/auth\/(otp\/verify|register\/complete|refresh)$/, variable: 'customerAccessToken' },
  admin: { match: /\/admin\/auth\/(login|refresh)$/, variable: 'adminAccessToken' },
};

const convert = (doc) =>
  new Promise((resolve, reject) =>
    Converter.convert(
      { type: 'json', data: doc },
      { folderStrategy: 'Tags', requestParametersResolution: 'Example', exampleParametersResolution: 'Example' },
      (err, result) => (err || !result.result ? reject(err ?? new Error(result.reason)) : resolve(result.output[0].data)),
    ),
  );

function addTokenScripts(items, saver) {
  for (const item of items) {
    if (item.item) {
      addTokenScripts(item.item, saver);
      continue;
    }
    const path = '/' + (item.request?.url?.path ?? []).join('/');
    if (!saver.match.test(path)) continue;
    item.event = [
      ...(item.event ?? []),
      {
        listen: 'test',
        script: {
          type: 'text/javascript',
          exec: [
            'const body = pm.response.json();',
            `if (body.success && body.data && body.data.accessToken) pm.environment.set('${saver.variable}', body.data.accessToken);`,
          ],
        },
      },
    ];
  }
}

const app = await NestFactory.create(AppModule, { logger: false, bodyParser: false });
configureApp(app);
await app.init();
const brand = app.get(AppConfig).get('BRAND_NAME_EN');
const docs = buildSwaggerDocuments(app, brand);

mkdirSync('docs/openapi', { recursive: true });
mkdirSync('docs/postman', { recursive: true });

for (const audience of ['customer', 'admin']) {
  const doc = { ...docs[audience], servers: [{ url: '{{baseUrl}}' }] };
  writeFileSync(`docs/openapi/${audience}.json`, JSON.stringify(docs[audience], null, 2) + '\n');

  const collection = await convert(doc);
  collection.info.name = `${brand} ${audience === 'customer' ? 'Customer' : 'Admin'} API`;
  const tokenVar = TOKEN_SAVERS[audience].variable;
  collection.auth = { type: 'bearer', bearer: [{ key: 'token', value: `{{${tokenVar}}}`, type: 'string' }] };
  addTokenScripts(collection.item, TOKEN_SAVERS[audience]);
  writeFileSync(`docs/postman/${audience}.postman_collection.json`, JSON.stringify(collection, null, 2) + '\n');
}

const environment = {
  id: 'dev-environment',
  name: `${brand} (dev)`,
  values: [
    { key: 'baseUrl', value: 'http://localhost:3000', enabled: true },
    { key: 'customerAccessToken', value: '', enabled: true },
    { key: 'adminAccessToken', value: '', enabled: true },
  ],
  _postman_variable_scope: 'environment',
};
writeFileSync('docs/postman/dev.postman_environment.json', JSON.stringify(environment, null, 2) + '\n');

await app.close();
console.log('Generated docs/openapi and docs/postman');

import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { resolveLanguage, type Language } from '../../domain/language.js';
import { requestContext } from '../../i18n/request-context.js';

const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Assigns a request id and language to every request, including unknown routes. */
export function requestContextMiddleware(defaultLanguage: Language) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = req.header('x-request-id');
    const requestId =
      incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    const language = resolveLanguage(req.header('accept-language'), defaultLanguage);
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Content-Language', language);
    requestContext.run({ requestId, language }, next);
  };
}

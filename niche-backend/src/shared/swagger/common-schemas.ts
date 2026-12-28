import { z } from 'zod';
import { ERROR_CODES } from '../domain/error-codes.js';

/**
 * Building blocks shared by every response schema. Schemas with `.meta({ id })` become named
 * entries in `components.schemas` of the OpenAPI documents and are referenced by `$ref`.
 * Objects are strict: a field the schema does not list fails the contract test (no accidental leaks).
 */

export const Id = z.string().min(1).meta({ id: 'Id', description: 'Resource id (24-character hex string).' });
export const Money = z.number().int().meta({ id: 'Money', description: 'Amount in fils (1 JOD = 1000 fils).' });
export const IsoDateTime = z.iso.datetime().meta({ id: 'IsoDateTime', description: 'UTC date-time, ISO 8601.' });
export const LocalizedText = z
  .strictObject({ ar: z.string(), en: z.string() })
  .meta({ id: 'LocalizedText', description: 'Text in both supported languages.' });

export const ImageMedia = z
  .strictObject({
    id: Id,
    kind: z.literal('image'),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
    urls: z.record(z.string(), z.string()).meta({ description: 'Variant name (thumb, medium, large) to public URL.' }),
  })
  .meta({ id: 'ImageMedia' });
export const VideoMedia = z.strictObject({ id: Id, kind: z.literal('video'), url: z.string() }).meta({ id: 'VideoMedia' });
export const MediaView = z.discriminatedUnion('kind', [ImageMedia, VideoMedia]).meta({ id: 'MediaView' });

export const PageMeta = z
  .strictObject({ page: z.number().int(), limit: z.number().int(), total: z.number().int(), totalPages: z.number().int() })
  .meta({ id: 'PageMeta' });

/** `meta` of a paginated list, optionally with extra keys. */
export const pageMetaWith = <Shape extends z.ZodRawShape>(extra: Shape) => PageMeta.extend(extra).strict();

export const Empty = z.null();
/** A list wrapped as the `data` of a response. */
export const list = <Item extends z.ZodType>(item: Item) => z.array(item);
export const nullable = <Item extends z.ZodType>(item: Item) => item.nullable();

/** The body of every failed request. Added as the `default` response of every operation. */
export const ErrorResponse = z
  .strictObject({
    success: z.literal(false),
    error: z.strictObject({
      code: z.enum(ERROR_CODES),
      message: z.string().meta({ description: 'Localized with Accept-Language.' }),
      details: z.array(
        z.strictObject({ field: z.string().optional(), rule: z.string().optional(), message: z.string().optional() }),
      ),
    }),
    requestId: z.string().meta({ description: 'Same value as the X-Request-Id response header.' }),
  })
  .meta({ id: 'ErrorResponse' });

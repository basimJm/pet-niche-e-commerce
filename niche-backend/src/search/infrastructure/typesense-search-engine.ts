import { Injectable, Logger } from '@nestjs/common';
import Typesense from 'typesense';
import type { CollectionCreateSchema } from 'typesense/lib/Typesense/Collections.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { SearchEngine, type EngineQuery, type EngineResult, type RebuildSession } from '../application/search-engine.js';
import type { SearchDocument } from '../domain/search-document.js';

const { Client, Errors } = Typesense;

const FULL_QUERY_BY = 'name_ar,name_en,keywords_ar,keywords_en,description_ar,description_en';
const FULL_QUERY_WEIGHTS = '10,10,5,5,1,1';
const AUTOCOMPLETE_QUERY_BY = 'name_ar,name_en';

const SORTS: Record<EngineQuery['sort'], string> = {
  relevance: '_text_match:desc,created_at:desc',
  price_asc: 'sale_price:asc,_text_match:desc',
  price_desc: 'sale_price:desc,_text_match:desc',
  newest: 'created_at:desc',
};

@Injectable()
export class TypesenseSearchEngine extends SearchEngine {
  private readonly logger = new Logger(TypesenseSearchEngine.name);
  private readonly client: InstanceType<typeof Client>;
  private readonly alias: string;
  private ensuring?: Promise<void>;

  constructor(private readonly config: AppConfig) {
    super();
    const timeoutMs = config.get('TYPESENSE_TIMEOUT_MS');
    this.client = new Client({
      nodes: [{ host: config.get('TYPESENSE_HOST'), port: config.get('TYPESENSE_PORT'), protocol: config.get('TYPESENSE_PROTOCOL') }],
      apiKey: config.get('TYPESENSE_API_KEY'),
      connectionTimeoutSeconds: timeoutMs / 1000,
      numRetries: 1,
      retryIntervalSeconds: 0.1,
    });
    this.alias = `${config.get('TYPESENSE_COLLECTION_PREFIX')}products`;
  }

  private schema(name: string): CollectionCreateSchema {
    return {
      name,
      fields: [
        { name: 'name_ar', type: 'string', locale: 'ar' },
        { name: 'name_en', type: 'string' },
        { name: 'description_ar', type: 'string', locale: 'ar' },
        { name: 'description_en', type: 'string' },
        { name: 'keywords_ar', type: 'string[]', locale: 'ar' },
        { name: 'keywords_en', type: 'string[]' },
        { name: 'category_id', type: 'string', facet: true },
        { name: 'sale_price', type: 'int64' },
        { name: 'in_stock', type: 'bool' },
        { name: 'is_recommended', type: 'bool' },
        { name: 'rating_avg', type: 'float' },
        { name: 'rating_count', type: 'int32' },
        { name: 'created_at', type: 'int64' },
      ],
    };
  }

  /** Vendor failures become one stable domain error; "not found" is left for the caller to handle. */
  private async call<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof Errors.ObjectNotFound) throw error;
      this.logger.warn({ err: error }, 'Typesense request failed');
      throw new AppError('SEARCH_UNAVAILABLE', { cause: error });
    }
  }

  private ensureCollection(): Promise<void> {
    this.ensuring ??= this.createInitialCollection().finally(() => {
      this.ensuring = undefined;
    });
    return this.ensuring;
  }

  private async createInitialCollection(): Promise<void> {
    const name = `${this.alias}_v0`;
    await this.call(async () => {
      try {
        await this.client.collections().create(this.schema(name));
      } catch (error) {
        if (!(error instanceof Errors.ObjectAlreadyExists)) throw error;
      }
      await this.client.aliases().upsert(this.alias, { collection_name: name });
    });
  }

  /** Runs `operation`, creating the empty index once if it does not exist yet. */
  private async withIndex<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await this.call(operation);
    } catch (error) {
      if (!(error instanceof Errors.ObjectNotFound)) throw error;
      await this.ensureCollection();
      return this.call(operation).catch((retryError: unknown) => {
        if (retryError instanceof Errors.ObjectNotFound) throw new AppError('SEARCH_UNAVAILABLE', { cause: retryError });
        throw retryError;
      });
    }
  }

  async upsert(document: SearchDocument): Promise<void> {
    await this.withIndex(() => this.client.collections(this.alias).documents().upsert(document));
  }

  async remove(id: string): Promise<void> {
    try {
      await this.call(() => this.client.collections(this.alias).documents(id).delete());
    } catch (error) {
      // A missing document or collection already means "not indexed".
      if (error instanceof Errors.ObjectNotFound) return;
      throw error;
    }
  }

  async search(query: EngineQuery): Promise<EngineResult> {
    const filters: string[] = [];
    if (query.categoryId) filters.push(`category_id:=${query.categoryId}`);
    if (query.minPrice !== undefined) filters.push(`sale_price:>=${query.minPrice}`);
    if (query.maxPrice !== undefined) filters.push(`sale_price:<=${query.maxPrice}`);
    if (query.availability) filters.push(`in_stock:=${query.availability === 'in_stock'}`);

    const autocomplete = query.mode === 'autocomplete';
    const response = await this.withIndex(() =>
      this.client
        .collections(this.alias)
        .documents()
        .search({
          q: query.q,
          query_by: autocomplete ? AUTOCOMPLETE_QUERY_BY : FULL_QUERY_BY,
          ...(autocomplete ? {} : { query_by_weights: FULL_QUERY_WEIGHTS }),
          prefix: true,
          num_typos: autocomplete ? Math.min(1, this.config.get('SEARCH_NUM_TYPOS')) : this.config.get('SEARCH_NUM_TYPOS'),
          filter_by: filters.join(' && '),
          sort_by: SORTS[query.sort],
          page: query.page,
          per_page: query.perPage,
          include_fields: 'id',
        }),
    );
    return {
      ids: (response.hits ?? []).map((hit) => String((hit.document as { id: string }).id)),
      total: response.found,
    };
  }

  async beginRebuild(): Promise<RebuildSession> {
    const fresh = `${this.alias}_${Date.now()}`;
    await this.call(() => this.client.collections().create(this.schema(fresh)));
    const drop = () => this.client.collections(fresh).delete().catch(() => undefined);
    return {
      add: async (documents) => {
        if (!documents.length) return;
        const results = await this.call(() => this.client.collections(fresh).documents().import(documents, { action: 'upsert' }));
        const failed = results.filter((r) => !r.success);
        if (failed.length) {
          this.logger.error({ failed: failed.length }, 'Typesense rejected documents during reindex');
          throw new AppError('SEARCH_UNAVAILABLE', { cause: new Error(`${failed.length} documents rejected`) });
        }
      },
      remove: async (ids) => {
        for (const id of ids) {
          try {
            await this.call(() => this.client.collections(fresh).documents(id).delete());
          } catch (error) {
            if (!(error instanceof Errors.ObjectNotFound)) throw error;
          }
        }
      },
      commit: async () => {
        const previous = await this.currentCollection();
        await this.call(() => this.client.aliases().upsert(this.alias, { collection_name: fresh }));
        if (previous && previous !== fresh) await this.client.collections(previous).delete().catch(() => undefined);
      },
      abort: async () => {
        await drop();
      },
    };
  }

  async exportAll(): Promise<SearchDocument[]> {
    const raw = await this.withIndex(() => this.client.collections(this.alias).documents().export());
    return raw
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as SearchDocument);
  }

  private async currentCollection(): Promise<string | undefined> {
    try {
      return (await this.client.aliases(this.alias).retrieve()).collection_name;
    } catch (error) {
      if (error instanceof Errors.ObjectNotFound) return undefined;
      throw new AppError('SEARCH_UNAVAILABLE', { cause: error });
    }
  }

  async stats() {
    const collection = await this.withIndex(() => this.client.collections(this.alias).retrieve());
    return { collection: collection.name, documents: collection.num_documents };
  }
}

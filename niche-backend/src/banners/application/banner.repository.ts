import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Banner, BannerInput } from '../domain/banner.js';

export abstract class BannerRepository {
  abstract list(filter: { isActive?: boolean }, page: PageRequest, sort: SortSpec[]): Promise<{ items: Banner[]; total: number }>;
  abstract find(id: string): Promise<Banner | null>;
  abstract create(input: BannerInput): Promise<Banner>;
  abstract update(id: string, patch: Partial<BannerInput>): Promise<Banner | null>;
  abstract delete(id: string): Promise<boolean>;
}

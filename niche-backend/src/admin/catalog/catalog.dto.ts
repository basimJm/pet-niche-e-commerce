import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PRODUCT_STATUSES, type ProductStatus } from '../../products/domain/product.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';

export class IdParam {
  @ApiProperty() @IsMongoId() id!: string;
}

export class VariantParams extends IdParam {
  @ApiProperty() @IsMongoId() variantId!: string;
}

export class LocalizedDto {
  @ApiProperty({ example: 'عمّان' }) @IsString() @Length(1, 200) ar!: string;
  @ApiProperty({ example: 'Amman' }) @IsString() @Length(1, 200) en!: string;
}

export class LongLocalizedDto {
  @ApiProperty() @IsString() @MaxLength(5000) ar!: string;
  @ApiProperty() @IsString() @MaxLength(5000) en!: string;
}

export class KeywordsDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(60, { each: true }) ar!: string[];
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(60, { each: true }) en!: string[];
}

export class SeoDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) title!: LocalizedDto;
  @ApiProperty({ type: LongLocalizedDto }) @ValidateNested() @Type(() => LongLocalizedDto) description!: LongLocalizedDto;
  @ApiProperty({ type: KeywordsDto }) @ValidateNested() @Type(() => KeywordsDto) keywords!: KeywordsDto;
}

export class DiscountDto {
  @ApiProperty({ enum: ['percentage', 'fixed'] }) @IsEnum(['percentage', 'fixed']) type!: 'percentage' | 'fixed';
  @ApiProperty({ description: 'Percentage 1-99, or fils for `fixed`.', example: 15 }) @IsInt() @Min(1) value!: number;
  @ApiPropertyOptional({ example: '2026-06-01T00:00:00.000Z' }) @IsOptional() @IsISO8601() startsAt?: string;
  @ApiPropertyOptional({ example: '2026-06-30T20:59:59.000Z' }) @IsOptional() @IsISO8601() endsAt?: string;
}

export class ColorDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) name!: LocalizedDto;
  @ApiPropertyOptional({ example: '#112233' }) @IsOptional() @Matches(/^#[0-9a-fA-F]{6}$/) hex?: string;
}

export class VariantDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) sku?: string;
  @ApiPropertyOptional({ type: ColorDto }) @IsOptional() @ValidateNested() @Type(() => ColorDto) color?: ColorDto;
  @ApiPropertyOptional({ example: 'M' }) @IsOptional() @IsString() @MaxLength(30) size?: string;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) @Max(1_000_000) quantity!: number;
  @ApiPropertyOptional({ type: [String], description: 'Media IDs shown when this variant is selected; must be in the product gallery.' })
  @IsOptional() @IsArray() @IsMongoId({ each: true }) imageIds?: string[];
}

export class VariantPatchDto {
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(60) sku?: string | null;
  @ApiPropertyOptional({ type: ColorDto, nullable: true }) @IsOptional() @ValidateNested() @Type(() => ColorDto) color?: ColorDto | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(30) size?: string | null;
  @ApiPropertyOptional({ minimum: 0 }) @IsOptional() @IsInt() @Min(0) @Max(1_000_000) quantity?: number;
  @ApiPropertyOptional({ minimum: 0, description: 'Alias of `quantity`: the available count. Wins when both are sent. `reserved` cannot be edited.' })
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) available?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsMongoId({ each: true }) imageIds?: string[];
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class ProductBaseDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) name!: LocalizedDto;
  @ApiProperty({ type: LongLocalizedDto }) @ValidateNested() @Type(() => LongLocalizedDto) description!: LongLocalizedDto;
  @ApiPropertyOptional({ description: 'Generated from the English name when omitted.' })
  @IsOptional() @Matches(SLUG) @MaxLength(100) slug?: string;
  @ApiProperty() @IsMongoId() categoryId!: string;
  @ApiProperty({ description: 'Price in fils (JOD 12.500 = 12500).', example: 12500 }) @IsInt() @Min(1) price!: number;
  @ApiProperty({ description: 'Private supplier cost in fils.', example: 7000 }) @IsInt() @Min(0) supplierCost!: number;
  @ApiPropertyOptional({ type: DiscountDto }) @IsOptional() @ValidateNested() @Type(() => DiscountDto) discount?: DiscountDto;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRecommended?: boolean;
  @ApiProperty({ type: SeoDto }) @ValidateNested() @Type(() => SeoDto) seo!: SeoDto;
  @ApiPropertyOptional({ type: [String], description: 'Ordered gallery of image media IDs.' })
  @IsOptional() @IsArray() @IsMongoId({ each: true }) mediaIds?: string[];
  @ApiPropertyOptional({ description: 'Video media ID.' }) @IsOptional() @IsMongoId() videoId?: string;
}

export class CreateProductDto extends ProductBaseDto {
  @ApiPropertyOptional({ description: 'The only supplier of this product; required to publish.' })
  @IsOptional() @IsMongoId() supplierId?: string;
  @ApiPropertyOptional({ enum: PRODUCT_STATUSES, default: 'draft' }) @IsOptional() @IsEnum(PRODUCT_STATUSES) status?: ProductStatus;
  @ApiProperty({ type: [VariantDto] }) @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => VariantDto) variants!: VariantDto[];
}

export class UpdateProductDto {
  @ApiPropertyOptional({ type: LocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) name?: LocalizedDto;
  @ApiPropertyOptional({ type: LongLocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LongLocalizedDto) description?: LongLocalizedDto;
  @ApiPropertyOptional() @IsOptional() @Matches(SLUG) @MaxLength(100) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() categoryId?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsMongoId() supplierId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) price?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) supplierCost?: number;
  @ApiPropertyOptional({ type: DiscountDto, nullable: true, description: '`null` removes the discount.' })
  @IsOptional() @ValidateNested() @Type(() => DiscountDto) discount?: DiscountDto | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRecommended?: boolean;
  @ApiPropertyOptional({ type: SeoDto }) @IsOptional() @ValidateNested() @Type(() => SeoDto) seo?: SeoDto;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsMongoId({ each: true }) mediaIds?: string[];
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsMongoId() videoId?: string | null;
}

export class StatusDto {
  @ApiProperty({ enum: PRODUCT_STATUSES }) @IsEnum(PRODUCT_STATUSES) status!: ProductStatus;
}

export class ProductListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PRODUCT_STATUSES }) @IsOptional() @IsEnum(PRODUCT_STATUSES) status?: ProductStatus;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() supplierId?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) minPrice?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxPrice?: number;
  @ApiPropertyOptional({ enum: ['in_stock', 'out_of_stock'] }) @IsOptional() @IsEnum(['in_stock', 'out_of_stock']) availability?: 'in_stock' | 'out_of_stock';
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() isRecommended?: boolean;
  @ApiPropertyOptional({ description: 'Name or slug.' }) @IsOptional() @IsString() @MaxLength(100) search?: string;
}

export class CategoryBodyDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) name!: LocalizedDto;
  @ApiProperty({ type: LongLocalizedDto }) @ValidateNested() @Type(() => LongLocalizedDto) description!: LongLocalizedDto;
  @ApiPropertyOptional() @IsOptional() @Matches(SLUG) @MaxLength(100) slug?: string;
  @ApiPropertyOptional({ nullable: true, description: 'Image media ID.' }) @IsOptional() @IsMongoId() imageId?: string | null;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CategoryPatchDto {
  @ApiPropertyOptional({ type: LocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) name?: LocalizedDto;
  @ApiPropertyOptional({ type: LongLocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LongLocalizedDto) description?: LongLocalizedDto;
  @ApiPropertyOptional() @IsOptional() @Matches(SLUG) @MaxLength(100) slug?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsMongoId() imageId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CategoryListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) search?: string;
}

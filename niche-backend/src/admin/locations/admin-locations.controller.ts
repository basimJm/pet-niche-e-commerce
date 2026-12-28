import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { LocationService } from '../../locations/application/location.service.js';
import type { Area, City } from '../../locations/domain/location.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { IdParam, LocalizedDto } from '../catalog/catalog.dto.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminDeleted } from '../catalog/admin-views.schemas.js';
import { AdminArea, AdminCity } from './admin-locations.schemas.js';

class CityBodyDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) name!: LocalizedDto;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
}
class CityPatchDto {
  @ApiPropertyOptional({ type: LocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) name?: LocalizedDto;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
class AreaBodyDto {
  @ApiProperty() @IsMongoId() cityId!: string;
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) name!: LocalizedDto;
  @ApiProperty({ description: 'Customer delivery fee in fils (JOD 2.500 = 2500).', example: 2500 })
  @IsInt() @Min(0) @Max(1_000_000) deliveryFee!: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
}
class AreaPatchDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() cityId?: string;
  @ApiPropertyOptional({ type: LocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) name?: LocalizedDto;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1_000_000) deliveryFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
class CityListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) search?: string;
}
class AreaListQuery extends CityListQuery {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() cityId?: string;
}

const cityView = (city: City) => ({
  id: city.id,
  name: city.name,
  sortOrder: city.sortOrder,
  isActive: city.isActive,
  createdAt: city.createdAt.toISOString(),
});
const areaView = (area: Area) => ({
  id: area.id,
  cityId: area.cityId,
  name: area.name,
  deliveryFee: area.deliveryFee,
  isActive: area.isActive,
  createdAt: area.createdAt.toISOString(),
});

const CITY_SORT = { sortOrder: 'sortOrder', createdAt: 'createdAt', name: 'name.en' };
const AREA_SORT = { createdAt: 'createdAt', name: 'name.en', deliveryFee: 'deliveryFee' };

@ApiTags('Admin / Locations')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/locations')
export class AdminLocationsController {
  constructor(
    private readonly locations: LocationService,
    private readonly pagination: PaginationService,
  ) {}

  @Get('cities')
  @ApiData(z.array(AdminCity), { meta: PageMeta })
  @ApiOperation({ summary: 'List cities.' })
  async cities(@Query() q: CityListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, CITY_SORT, [{ field: 'sortOrder', direction: 1 }, { field: 'name.en', direction: 1 }]);
    const { items, total } = await this.locations.listCities({ isActive: q.isActive, search: q.search }, page, sort);
    return paginated(items.map(cityView), this.pagination.meta(page, total));
  }

  @Post('cities')
  @ApiData(AdminCity, { status: 201 })
  @ApiOperation({ summary: 'Create a city.' })
  async createCity(@Body() dto: CityBodyDto) {
    return ok(cityView(await this.locations.createCity({ name: dto.name, sortOrder: dto.sortOrder ?? 0, isActive: dto.isActive ?? true })));
  }

  @Get('cities/:id')
  @ApiData(AdminCity)
  @ApiOperation({ summary: 'Get a city.' })
  async city(@Param() { id }: IdParam) {
    return ok(cityView(await this.locations.getCity(id)));
  }

  @Patch('cities/:id')
  @ApiData(AdminCity)
  @ApiOperation({ summary: 'Update a city.' })
  async updateCity(@Param() { id }: IdParam, @Body() dto: CityPatchDto) {
    return ok(cityView(await this.locations.updateCity(id, dto)));
  }

  @Delete('cities/:id')
  @ApiData(AdminDeleted)
  @ApiOperation({ summary: 'Delete a city that has no areas.' })
  async deleteCity(@Param() { id }: IdParam) {
    await this.locations.deleteCity(id);
    return ok({ deleted: true });
  }

  @Get('areas')
  @ApiData(z.array(AdminArea), { meta: PageMeta })
  @ApiOperation({ summary: 'List areas with their delivery fees.' })
  async areas(@Query() q: AreaListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, AREA_SORT, [{ field: 'name.en', direction: 1 }]);
    const { items, total } = await this.locations.listAreas(
      { cityId: q.cityId, isActive: q.isActive, search: q.search },
      page,
      sort,
    );
    return paginated(items.map(areaView), this.pagination.meta(page, total));
  }

  @Post('areas')
  @ApiData(AdminArea, { status: 201 })
  @ApiOperation({ summary: 'Create an area with its fixed delivery fee.' })
  async createArea(@Body() dto: AreaBodyDto) {
    return ok(
      areaView(
        await this.locations.createArea({
          cityId: dto.cityId,
          name: dto.name,
          deliveryFee: dto.deliveryFee,
          isActive: dto.isActive ?? true,
        }),
      ),
    );
  }

  @Get('areas/:id')
  @ApiData(AdminArea)
  @ApiOperation({ summary: 'Get an area.' })
  async area(@Param() { id }: IdParam) {
    return ok(areaView(await this.locations.getArea(id)));
  }

  @Patch('areas/:id')
  @ApiData(AdminArea)
  @ApiOperation({ summary: 'Update an area or its delivery fee. Existing orders keep their snapshot.' })
  async updateArea(@Param() { id }: IdParam, @Body() dto: AreaPatchDto) {
    return ok(areaView(await this.locations.updateArea(id, dto)));
  }

  @Delete('areas/:id')
  @ApiData(AdminDeleted)
  @ApiOperation({ summary: 'Delete an area that no address uses.' })
  async deleteArea(@Param() { id }: IdParam) {
    await this.locations.deleteArea(id);
    return ok({ deleted: true });
  }
}


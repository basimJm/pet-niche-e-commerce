import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';
import { LocationService } from '../../locations/application/location.service.js';
import { AppError } from '../../shared/domain/app-error.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { CustomerArea, CustomerCity } from './customer-locations.schemas.js';

class CityParam {
  @ApiProperty() @IsMongoId() cityId!: string;
}

@ApiTags('Customer / Locations')
@Controller('customer/locations')
export class CustomerLocationsController {
  constructor(
    private readonly locations: LocationService,
    private readonly pagination: PaginationService,
  ) {}

  @Get('cities')
  @ApiData(z.array(CustomerCity), { meta: PageMeta })
  @ApiOperation({ summary: 'Active cities, in display order.' })
  async cities(@Query() q: PaginationQueryDto) {
    const page = this.pagination.resolve(q);
    const { items, total } = await this.locations.listCities({ isActive: true }, page, [
      { field: 'sortOrder', direction: 1 },
      { field: 'name.en', direction: 1 },
    ]);
    return paginated(
      items.map((c) => ({ id: c.id, name: c.name })),
      this.pagination.meta(page, total),
    );
  }

  @Get('cities/:cityId/areas')
  @ApiData(z.array(CustomerArea), { meta: PageMeta })
  @ApiOperation({ summary: 'Active areas of a city with the delivery fee (fils).' })
  async areas(@Param() { cityId }: CityParam, @Query() q: PaginationQueryDto) {
    const city = await this.locations.getCity(cityId);
    if (!city.isActive) throw new AppError('RESOURCE_NOT_FOUND');
    const page = this.pagination.resolve(q);
    const { items, total } = await this.locations.listAreas({ cityId, isActive: true }, page, [
      { field: 'name.en', direction: 1 },
    ]);
    return paginated(
      items.map((a) => ({ id: a.id, cityId: a.cityId, name: a.name, deliveryFee: a.deliveryFee })),
      this.pagination.meta(page, total),
    );
  }
}


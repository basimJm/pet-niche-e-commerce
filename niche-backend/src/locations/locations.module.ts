import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LocationRepository } from './application/location.repository.js';
import { LocationService } from './application/location.service.js';
import { MongoLocationRepository } from './infrastructure/mongo-location.repository.js';
import { AreaDoc, AreaSchema, CityDoc, CitySchema } from './infrastructure/location.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CityDoc.name, schema: CitySchema },
      { name: AreaDoc.name, schema: AreaSchema },
    ]),
  ],
  providers: [LocationService, { provide: LocationRepository, useClass: MongoLocationRepository }],
  exports: [LocationService],
})
export class LocationsModule {}

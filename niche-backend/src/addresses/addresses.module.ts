import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AddressRepository, LocationDirectory } from './application/address.repository.js';
import { AddressService } from './application/address.service.js';
import { AddressDoc, AddressSchema } from './infrastructure/address.schema.js';
import { MongoAddressRepository } from './infrastructure/mongo-address.repository.js';
import { MongoLocationDirectory } from './infrastructure/mongo-location-directory.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: AddressDoc.name, schema: AddressSchema }])],
  providers: [
    AddressService,
    { provide: AddressRepository, useClass: MongoAddressRepository },
    { provide: LocationDirectory, useClass: MongoLocationDirectory },
  ],
  exports: [AddressService],
})
export class AddressesModule {}

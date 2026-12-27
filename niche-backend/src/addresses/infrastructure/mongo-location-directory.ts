import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection } from 'mongoose';
import { LocationDirectory } from '../application/address.repository.js';

/**
 * Reads the `areas` collection owned by the locations module (added in phase 3),
 * so addresses never depend on that module's internals.
 */
@Injectable()
export class MongoLocationDirectory extends LocationDirectory {
  constructor(@InjectConnection() private readonly connection: Connection) {
    super();
  }

  async areaBelongsToCity(areaId: string, cityId: string) {
    if (!isValidObjectId(areaId) || !isValidObjectId(cityId)) return false;
    const found = await this.connection.collection('areas').findOne(
      { _id: new Types.ObjectId(areaId), cityId: new Types.ObjectId(cityId), isActive: { $ne: false } },
      { projection: { _id: 1 } },
    );
    return found !== null;
  }
}

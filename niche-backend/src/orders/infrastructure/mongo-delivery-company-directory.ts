import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection } from 'mongoose';
import { DeliveryCompanyDirectory } from '../application/order.repository.js';

@Injectable()
export class MongoDeliveryCompanyDirectory extends DeliveryCompanyDirectory {
  constructor(@InjectConnection() private readonly connection: Connection) {
    super();
  }

  async exists(id: string) {
    if (!isValidObjectId(id)) return false;
    const found = await this.connection
      .collection('delivery_companies')
      .findOne({ _id: new Types.ObjectId(id), isActive: { $ne: false } }, { projection: { _id: 1 } });
    return found !== null;
  }
}

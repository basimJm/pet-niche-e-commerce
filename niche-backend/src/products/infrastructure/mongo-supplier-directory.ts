import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection } from 'mongoose';
import { SupplierDirectory } from '../application/supplier-directory.js';

@Injectable()
export class MongoSupplierDirectory extends SupplierDirectory {
  constructor(@InjectConnection() private readonly connection: Connection) {
    super();
  }

  async exists(id: string) {
    if (!isValidObjectId(id)) return false;
    const found = await this.connection
      .collection('suppliers')
      .findOne({ _id: new Types.ObjectId(id), isActive: { $ne: false } }, { projection: { _id: 1 } });
    return found !== null;
  }
}

import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Outbox } from '../../application/outbox.js';
import { MongoOutbox } from './mongo-outbox.js';
import { OutboxDispatcher, OutboxPublishers } from './outbox-dispatcher.js';
import { OutboxEventDoc, OutboxEventSchema } from './outbox-event.schema.js';

@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: OutboxEventDoc.name, schema: OutboxEventSchema }])],
  providers: [OutboxPublishers, OutboxDispatcher, { provide: Outbox, useClass: MongoOutbox }],
  exports: [Outbox, OutboxPublishers, OutboxDispatcher],
})
export class OutboxModule {}

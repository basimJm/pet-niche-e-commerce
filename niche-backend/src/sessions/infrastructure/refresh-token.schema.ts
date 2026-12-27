import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ collection: 'refresh_tokens', timestamps: { createdAt: true, updatedAt: false } })
export class RefreshTokenDoc {
  @Prop({ required: true, enum: ['customer', 'admin'] }) audience!: 'customer' | 'admin';
  @Prop({ required: true }) subjectId!: string;
  @Prop({ required: true, index: true }) family!: string;
  @Prop({ required: true, unique: true }) tokenHash!: string;
  @Prop({ required: true }) expiresAt!: Date;
  @Prop() usedAt?: Date;
  @Prop() revokedAt?: Date;
  @Prop() ip?: string;
  @Prop() userAgent?: string;
}

export type RefreshTokenDocument = HydratedDocument<RefreshTokenDoc>;
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshTokenDoc);
RefreshTokenSchema.index({ audience: 1, subjectId: 1 });
// Mongo removes expired tokens on its own; the sliding window keeps live ones fresh.
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

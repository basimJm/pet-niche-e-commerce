import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

/** One counter per term and UTC day, so popularity can be summed over any rolling window. */
@Schema({ collection: 'search_terms_daily', timestamps: false })
export class SearchTermDoc {
  @Prop({ type: String, required: true }) term!: string;
  @Prop({ type: Date, required: true }) day!: Date;
  @Prop({ type: Number, required: true, default: 0 }) count!: number;
}
export const SearchTermSchema = SchemaFactory.createForClass(SearchTermDoc);
SearchTermSchema.index({ term: 1, day: 1 }, { unique: true });
// Also serves window scans. Buckets older than the largest allowed window (365 days) are useless.
SearchTermSchema.index({ day: 1 }, { expireAfterSeconds: 400 * 86_400 });

@Schema({ collection: 'recent_searches', timestamps: false })
export class RecentSearchDoc {
  @Prop({ type: Types.ObjectId, required: true }) customerId!: Types.ObjectId;
  @Prop({ type: String, required: true }) term!: string;
  @Prop({ type: String, required: true }) query!: string;
  @Prop({ type: Date, required: true }) searchedAt!: Date;
}
export const RecentSearchSchema = SchemaFactory.createForClass(RecentSearchDoc);
RecentSearchSchema.index({ customerId: 1, term: 1 }, { unique: true });
RecentSearchSchema.index({ customerId: 1, searchedAt: -1 });

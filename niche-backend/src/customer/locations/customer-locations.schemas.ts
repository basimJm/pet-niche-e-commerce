import { z } from 'zod';
import { Id, LocalizedText, Money } from '../../shared/swagger/common-schemas.js';

export const CustomerCity = z.strictObject({ id: Id, name: LocalizedText }).meta({ id: 'CustomerCity' });

export const CustomerArea = z
  .strictObject({ id: Id, cityId: Id, name: LocalizedText, deliveryFee: Money })
  .meta({ id: 'CustomerArea' });

import type { Locale } from '@niche/core';
import { messages, translate, type MessageKey } from '@/i18n';

/** Customer-facing wording for an order status; an unknown status shows as-is rather than breaking the page. */
export function statusLabel(locale: Locale, status: string): string {
  return status in messages.en.orders.status ? translate(locale, `orders.status.${status}` as MessageKey) : status;
}

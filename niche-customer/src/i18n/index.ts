import { createI18n, type MessageKeyOf } from '@niche/core';
import { ar } from './ar';
import { en } from './en';

export const { messages, translate } = createI18n({ ar, en });
export type MessageKey = MessageKeyOf<typeof en>;

import type { Env } from '../../shared/config/env.schema.js';

export interface SettingDefinition {
  /** Integer setting; `env` names the variable that provides the default until an admin changes it. */
  min: number;
  max: number;
  env: keyof Env;
  description: string;
}

export const SETTING_DEFINITIONS = {
  'search.popularWindowDays': {
    min: 1,
    max: 365,
    env: 'SEARCH_POPULAR_WINDOW_DAYS',
    description: 'Rolling window, in days, used to rank popular searches.',
  },
  'catalog.bestSellersWindowDays': {
    min: 1,
    max: 365,
    env: 'BEST_SELLERS_WINDOW_DAYS',
    description: 'Rolling window, in days, of delivered sales used to rank best sellers.',
  },
  'cart.maxItemQuantity': {
    min: 1,
    max: 1000,
    env: 'CART_MAX_ITEM_QUANTITY',
    description: 'Maximum quantity of one variant a customer can hold in the cart or order.',
  },
  'order.minOrderValue': {
    min: 0,
    max: 1_000_000_000,
    env: 'ORDER_MIN_VALUE',
    description: 'Minimum order value (after discounts, before delivery) in fils. 0 disables the minimum.',
  },
} as const satisfies Record<string, SettingDefinition>;

export type SettingKey = keyof typeof SETTING_DEFINITIONS;

export const isSettingKey = (key: string): key is SettingKey => Object.hasOwn(SETTING_DEFINITIONS, key);

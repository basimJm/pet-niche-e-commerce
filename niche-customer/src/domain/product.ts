import type { Locale } from '@niche/core';
import type { Media, Product } from './types';

export type Variant = Product['variants'][number];

export const variantLabel = (variant: Variant, locale: Locale): string => [variant.color?.name[locale], variant.size].filter(Boolean).join(' · ');

/** The option pre-selected on the page: the first one that can be bought. */
export const defaultVariant = (product: Product): Variant | null => product.variants.find((v) => v.inStock) ?? null;

/** A variant with its own photos shows them; otherwise the product photos stay. */
export const galleryFor = (product: Product, variant: Variant | null): Media[] => (variant && variant.images.length > 0 ? variant.images : product.images);

/** Average rating as a whole-star count for display, 0..5. */
export const filledStars = (average: number): number => Math.max(0, Math.min(5, Math.round(average)));

/** How many units the quantity picker offers. */
export const quantityOptions = (max: number): number[] => Array.from({ length: Math.max(1, max) }, (_, i) => i + 1);

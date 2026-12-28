import type { CustomerComponents } from '@niche/api-client';

type Schemas = CustomerComponents['schemas'];

// Aliases of the generated API types: no hand-written response types.
export type ProductCard = Schemas['CustomerProductCard'];
export type Product = Schemas['CustomerProduct'];
export type Category = Schemas['CustomerCategory'];
export type Banner = Schemas['CustomerBanner'];
export type Media = Schemas['MediaView'];
export type PageMeta = Schemas['PageMeta'];

import type { CustomerComponents } from '@niche/api-client';

type Schemas = CustomerComponents['schemas'];

// Aliases of the generated API types: no hand-written response types.
export type ProductCard = Schemas['CustomerProductCard'];
export type Product = Schemas['CustomerProduct'];
export type Category = Schemas['CustomerCategory'];
export type Banner = Schemas['CustomerBanner'];
export type Media = Schemas['MediaView'];
export type PageMeta = Schemas['PageMeta'];
export type Profile = Schemas['CustomerProfile'];
export type Address = Schemas['CustomerAddress'];
export type AddressInput = Schemas['SaveAddressDto'];
export type AddressPatch = Schemas['UpdateAddressDto'];
export type RegistrationInput = Schemas['CompleteRegistrationDto'];
export type Cart = Schemas['CustomerCart'];
export type CartLine = Schemas['CustomerCartLine'];
export type Order = Schemas['CustomerOrder'];
export type OrderSummary = Schemas['CustomerOrderSummary'];
export type Review = Schemas['CustomerReview'];
export type OwnReview = Schemas['CustomerOwnReview'];
export type SitemapProduct = Schemas['CustomerSitemapProduct'];
export type OwnReviewListItem = Schemas['CustomerOwnReviewListItem'];
export type RatingSummary = Schemas['CustomerRatingSummary'];
export type AppNotification = Schemas['CustomerNotification'];
export type City = Schemas['CustomerCity'];
export type Area = Schemas['CustomerArea'];
export type Suggestion = Schemas['CustomerSearchSuggestion'];
export type RecentSearch = Schemas['CustomerRecentSearch'];
export type PageLink = Schemas['CustomerPageLink'];
export type StaticPage = Schemas['CustomerPage'];
export type PlaceOrderInput = Schemas['ConfirmOrderDto'];
export type Localized = Schemas['LocalizedText'];

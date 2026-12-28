import type { Page } from '@niche/api-client';
import type {
  Address, AddressInput, AddressPatch, AppNotification, Area, Banner, Cart, Category, City, Order, OrderSummary, OwnReview, OwnReviewListItem, SitemapProduct, PageLink, PageMeta,
  PlaceOrderInput, Product, ProductCard, Profile, RatingSummary, RecentSearch, RegistrationInput, Review, StaticPage, Suggestion,
} from '../domain/types';

export interface ProductQuery {
  categoryId?: string;
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  availability?: 'in_stock' | 'out_of_stock';
  sort?: string;
  page?: number;
  limit?: number;
}

export interface ReviewsPage {
  items: Review[];
  meta: PageMeta;
  summary: RatingSummary;
}

/** What the server-rendered public pages need from the catalog; implemented by the API (or mocks) in infrastructure. */
export interface CatalogGateway {
  banners(): Promise<Banner[]>;
  categories(): Promise<Category[]>;
  category(idOrSlug: string): Promise<Category | null>;
  bestSellers(): Promise<ProductCard[]>;
  newArrivals(): Promise<ProductCard[]>;
  recommended(): Promise<ProductCard[]>;
  products(query: ProductQuery): Promise<Page<ProductCard[]>>;
  product(idOrSlug: string): Promise<Product | null>;
  related(idOrSlug: string): Promise<ProductCard[]>;
  reviews(idOrSlug: string, query: { page?: number; limit?: number; sort?: string; rating?: number }): Promise<ReviewsPage>;
  /** Slug and last update of every published product, one page at a time (sitemap only). */
  sitemapProducts(page: number, limit: number): Promise<Page<SitemapProduct[]>>;
}

export interface SearchResults {
  items: ProductCard[];
  meta: PageMeta;
  popularSearches: string[];
}

export interface SearchResultsGateway {
  search(query: ProductQuery & { q: string }): Promise<SearchResults>;
}

export interface ContentGateway {
  pages(): Promise<PageLink[]>;
  page(slug: string): Promise<StaticPage | null>;
}

export type OtpVerification = { isNewUser: false; customer: Profile } | { isNewUser: true; registrationToken: string };

/** Everything below runs in the browser with the in-memory access token. */
export interface AuthGateway {
  requestOtp(phone: string): Promise<{ resendAfterSeconds: number; expiresInSeconds: number }>;
  verifyOtp(phone: string, code: string): Promise<OtpVerification>;
  register(input: RegistrationInput): Promise<Profile>;
  /** Restores the session from the refresh cookie; null when signed out. */
  restore(): Promise<Profile | null>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  updateProfile(input: { firstName?: string; lastName?: string }): Promise<Profile>;
}

export interface CartGateway {
  get(): Promise<Cart>;
  add(productId: string, variantId: string, quantity: number): Promise<Cart>;
  setQuantity(variantId: string, quantity: number): Promise<Cart>;
  remove(variantId: string): Promise<Cart>;
  clear(): Promise<void>;
}

export interface WishlistGateway {
  list(page: number, limit: number): Promise<Page<ProductCard[]>>;
  /** Ids of saved products, for the heart state on cards. */
  ids(): Promise<string[]>;
  add(productId: string): Promise<void>;
  remove(productId: string): Promise<void>;
}

export interface OrdersGateway {
  list(query: { page: number; limit: number; group?: 'active' | 'closed' }): Promise<Page<OrderSummary[]>>;
  get(idOrNumber: string): Promise<Order>;
  cancel(idOrNumber: string): Promise<Order>;
  place(input: PlaceOrderInput, idempotencyKey: string): Promise<Order>;
}

export interface AddressesGateway {
  list(): Promise<Address[]>;
  create(input: AddressInput): Promise<Address>;
  update(id: string, patch: AddressPatch): Promise<Address>;
  remove(id: string): Promise<void>;
  makeDefault(id: string): Promise<Address>;
  cities(): Promise<City[]>;
  areas(cityId: string): Promise<Area[]>;
}

export interface NotificationsGateway {
  list(query: { page: number; limit: number; unread?: boolean }): Promise<Page<AppNotification[]> & { unread: number }>;
  unreadCount(): Promise<number>;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
}

export interface ReviewsGateway {
  mine(page: number, limit: number): Promise<Page<OwnReviewListItem[]>>;
  forProduct(idOrSlug: string): Promise<OwnReview | null>;
  save(idOrSlug: string, input: { rating: number; comment?: string }): Promise<OwnReview>;
}

export interface SearchGateway {
  suggestions(q: string): Promise<Suggestion[]>;
  popular(): Promise<string[]>;
  recent(): Promise<RecentSearch[]>;
  removeRecent(id: string): Promise<void>;
  clearRecent(): Promise<void>;
  /** Saves the term in the signed-in customer's recent searches (the API does it as part of a search). */
  record(q: string): Promise<void>;
}

export interface ProductsGateway {
  get(idOrSlug: string): Promise<Product>;
}

export interface Services {
  products: ProductsGateway;
  auth: AuthGateway;
  cart: CartGateway;
  wishlist: WishlistGateway;
  orders: OrdersGateway;
  addresses: AddressesGateway;
  notifications: NotificationsGateway;
  reviews: ReviewsGateway;
  search: SearchGateway;
}

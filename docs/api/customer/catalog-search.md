# Customer: catalog and search



## 9.6 Catalog

Public (no token). Catalog text is always `{ "ar": "...", "en": "..." }`; pick the language in the client. Prices are fils. Customers never receive supplier data, supplier cost, stock counts or draft/archived products. Only `active` and `out_of_stock` products are visible; use `inStock` to decide whether to allow adding to the cart.

Media object: image `{ "id", "kind": "image", "width", "height", "urls": { "thumb", "medium", "large" } }` (WebP, 200/600/1200 px wide by default), video `{ "id", "kind": "video", "url" }`.

Product card (lists): `{ "id", "slug", "name", "categoryId", "inStock", "price", "salePrice", "onSale", "image" }`.

Product detail adds `description`, `status`, `discount` (`{ "type", "value", "endsAt" }` or `null`; only while active), `isRecommended`, `seo`, `images[]`, `video`, `variants[]` (`{ "id", "sku", "color": { "name", "hex" }, "size", "inStock", "images[]" }`) and `createdAt`. `salePrice` already includes the active discount; show `price` struck through when `onSale` is true.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/customer/categories` | Active categories: `{ "id", "slug", "name", "description", "image" }`. Sort `sortOrder` order. |
| GET | `/customer/categories/:idOrSlug` | One category. |
| GET | `/customer/products` | Paginated cards. Filters: `categoryId`, `categorySlug`, `minPrice`, `maxPrice` (fils, applied to the sale price), `availability` (`in_stock` or `out_of_stock`). Sort: `createdAt`, `price` (sale price); default `-createdAt`. |
| GET | `/customer/sitemap/products` | For the sitemap. Published products ordered by `slug`: `data` is `[{ slug, updatedAt }]` and `meta` the usual page object. `page`, `limit` (default and maximum 5000). No prices, costs or supplier data. `422 VALIDATION_FAILED` above the limit. |
| GET | `/customer/products/new-arrivals` | Newest first, same paging and filters. |
| GET | `/customer/products/best-sellers` | Public. `data`: product cards (not paginated), most units first. Counts units in orders delivered during the last `catalog.bestSellersWindowDays` days (admin setting, default `BEST_SELLERS_WINDOW_DAYS`=30); products no longer published are skipped; at most `BEST_SELLERS_MAX_ITEMS`. |
| GET | `/customer/products/recommended` | Optional bearer token. `data`: product cards (not paginated), at most `RECOMMENDED_MAX_ITEMS`. Guests (and an invalid token) get products the admin flagged `isRecommended`, newest first. A signed-in customer gets the flagged ones first, then newest products from the categories of their past orders and wishlist until the limit is reached. |
| GET | `/customer/products/:idOrSlug` | Product detail. |
| GET | `/customer/products/:idOrSlug/related` | Same category, excluding the product; limit from `RELATED_PRODUCTS_LIMIT`. |

Errors: `404 RESOURCE_NOT_FOUND`, `422 VALIDATION_FAILED`.

## 9.7 Search

Powered by Typesense: Arabic and English names, descriptions and keywords, typo tolerance (up to `SEARCH_NUM_TYPOS`), prefix matching, Arabic normalisation (`ة`/`ه`, `أ`/`ا`, diacritics and Arabic digits are ignored). Only `active` and `out_of_stock` products are searchable. Results are rebuilt from the database, so prices and stock flags are always current; ranking and the price filter/sort use the index, which is updated asynchronously (within a few seconds of an admin change). Product pages, cart and checkout always read price and stock from the database, never from the index.

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/customer/search` | Optional | Query: `q` (required, `SEARCH_MIN_QUERY_LENGTH`-`SEARCH_MAX_QUERY_LENGTH` characters after trimming), `categoryId`, `minPrice`, `maxPrice` (fils, sale price), `availability` (`in_stock`/`out_of_stock`), `sort` (`relevance` default, `price`, `-price`, `createdAt`, `-createdAt`), `page`, `limit`. Response is paginated product cards (same as 9.6 above). When nothing matches, `meta.popularSearches` lists popular terms to suggest. Sending a valid bearer token also saves the term in the customer's recent searches; a missing or invalid token is treated as anonymous. |
| GET | `/customer/search/suggestions?q=` | No | Autocomplete: `data`: `[{ "id", "slug", "name": { "ar", "en" } }]`, at most `SEARCH_SUGGESTIONS_LIMIT`. Input shorter than the minimum returns `[]`. |
| GET | `/customer/search/popular` | No | `data`: `["bag", ...]` most searched terms over a rolling window (`search.popularWindowDays` setting, default 30 days); only page-1 searches that returned results count. |
| GET | `/customer/search/recent` | Customer | `data`: `[{ "id", "query", "searchedAt" }]`, newest first, at most `SEARCH_RECENT_LIMIT`. Stored only for signed-in customers. |
| DELETE | `/customer/search/recent/:id` | Customer | Removes one entry (`404 RESOURCE_NOT_FOUND` if it is not yours). |
| DELETE | `/customer/search/recent` | Customer | Clears all of them. |

Rate limited with the `SEARCH` limiter (`429 RATE_LIMITED`). Debounce autocomplete calls in the client.

Errors: `422 VALIDATION_FAILED` (`q` missing, too short/long, bad `sort`), `503 SEARCH_UNAVAILABLE` (search engine unreachable; the rest of the catalog still works, so fall back to browsing), `401 UNAUTHENTICATED` (recent searches).

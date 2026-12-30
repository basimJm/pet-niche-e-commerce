import { commonEn } from '@niche/core';

export const en = {
  ...commonEn,
  nav: {
    home: 'Home', shop: 'Shop', cart: 'Cart', account: 'Account', main: 'Main', mobile: 'Quick navigation', wishlist: 'Wishlist',
    notifications: 'Notifications', login: 'Sign in', orders: 'Orders', search: 'Search', menu: 'Menu',
  },
  home: { bestSellers: 'Best sellers', newArrivals: 'New arrivals', recommended: 'Recommended for you', shopNow: 'Shop now', categories: 'Shop by pet', seeAll: 'See all', heroTitle: 'Everything your pet loves', heroSubtitle: 'Food, toys and comfort picked with care.', heroEyebrow: 'Pet supplies, picked with care', browse: 'Explore categories', shopByCategory: 'Shop by category', viewAll: 'View all',
    valueDeliveryTitle: 'Delivered to your door', valueDeliveryText: 'Fast delivery across the kingdom.', valueCodTitle: 'Pay on delivery', valueCodText: 'Cash on delivery, no card needed.',
    valueQualityTitle: 'Picked with care', valueQualityText: 'Food, toys and comfort we trust for our own pets.', },
  product: {
    addToCart: 'Add to cart', outOfStock: 'Out of stock', from: 'From {price}', buyNow: 'Buy now', quantity: 'Quantity', variants: 'Options', chooseVariant: 'Choose an option',
    added: 'Added to your cart', description: 'Description', related: 'You may also like', gallery: 'Product images', image: 'Image {n} of {total}', inStock: 'In stock',
    lowStock: 'Only a few left', reviews: 'Reviews', noReviews: 'No reviews yet', reviewsCount: '{count} reviews', sortNewest: 'Newest', sortHighest: 'Highest rated', sortLowest: 'Lowest rated',
    allRatings: 'All ratings', stars: '{n} stars', loadMore: 'More reviews', save: 'Save to wishlist', unsave: 'Remove from wishlist', saved: 'Saved to your wishlist', unsaved: 'Removed from your wishlist',
    unavailable: 'Unavailable', maxQuantity: 'You can add up to {max} of this item', sale: 'Sale', rating: 'Rated {average} out of 5', writeReview: 'Write a review', editReview: 'Edit your review',
    yourRating: 'Your rating', yourComment: 'Your comment', submitReview: 'Save review', reviewSaved: 'Thanks, your review is saved', verified: 'Verified purchase', perkDelivery: 'Fast delivery', perkCod: 'Cash on delivery', perkQuality: 'Picked with care', delivery: 'Delivery and payment',
    deliveryText: 'We deliver to your door. Pay in cash when your order arrives.', detailsTitle: 'Product details', detailSku: 'SKU', detailSize: 'Size', detailColor: 'Colour', returnsTitle: 'Returns and care', returnsText: 'Unopened items can be returned within the period in our return policy. Check the label for care and storage.', quickAdd: 'Quick add',
  },
  catalog: {
    title: 'All products', category: 'Category', results: '{count} products', sort: 'Sort by', sortNewest: 'Newest', sortPriceAsc: 'Price: low to high', sortPriceDesc: 'Price: high to low',
    availability: 'Availability', all: 'All', inStockOnly: 'In stock', outOfStock: 'Out of stock', price: 'Price', minPrice: 'Min', maxPrice: 'Max', apply: 'Apply', clear: 'Clear filters',
    filters: 'Filters', emptyTitle: 'No products match', emptyText: 'Try changing or clearing the filters.', pagination: 'Pages', previous: 'Previous', next: 'Next', page: 'Page {page} of {total}',
    categories: 'Categories', breadcrumb: 'Breadcrumb', notFoundCategory: 'Category not found',
  },
  search: {
    title: 'Search', placeholder: 'Search for products', label: 'Search the store', submit: 'Search', clear: 'Clear', suggestions: 'Suggestions', popular: 'Popular searches', recent: 'Recent searches',
    removeRecent: 'Remove {term}', clearRecent: 'Clear all', resultsFor: 'Results for "{q}"', noResults: 'Nothing found for "{q}"', tryPopular: 'Try one of these instead', tooShort: 'Type at least {min} characters',
    unavailable: 'Search is temporarily unavailable', unavailableText: 'You can still browse the full catalog.', browse: 'Browse all products', enterTerm: 'Type what you are looking for', open: 'Open search', close: 'Close search',
  },
  auth: {
    loginTitle: 'Sign in or create an account', loginText: 'We will text you a code. No password needed.', phone: 'Mobile number', phoneHint: 'Example: 07 9123 4567', sendCode: 'Send code',
    codeTitle: 'Enter the code', codeText: 'We sent a {length}-digit code to {phone}.', code: 'Verification code', verify: 'Verify', resend: 'Resend code', resendIn: 'Resend in {seconds}s',
    changePhone: 'Use another number', registerTitle: 'Almost done', registerText: 'Tell us your name to finish creating your account.', firstName: 'First name', lastName: 'Last name', finish: 'Create account',
    welcome: 'Welcome back', created: 'Your account is ready', logout: 'Sign out', logoutAll: 'Sign out of all devices', signedOut: 'You are signed out', required: 'Please sign in to continue', restoring: 'Restoring your session',
    invalidPhone: 'Enter a valid mobile number', invalidCode: 'Enter the {length}-digit code', nameRequired: 'Enter your name', back: 'Back',
  },
  cart: {
    title: 'Your cart', empty: 'Your cart is empty', emptyText: 'Add something your pet will love.', continue: 'Continue shopping', remove: 'Remove', removed: 'Removed from your cart', clear: 'Empty cart',
    cleared: 'Your cart is now empty', quantity: 'Quantity of {name}', increase: 'Increase quantity', decrease: 'Decrease quantity', subtotal: 'Subtotal', delivery: 'Delivery', deliveryAtCheckout: 'Calculated at checkout',
    total: 'Total', checkout: 'Checkout', summary: 'Order summary', issueOutOfStock: 'Out of stock', issueLimited: 'Only {max} available', issueUnavailable: 'No longer available', fix: 'Fix the highlighted items to continue',
    minOrder: 'Minimum order is {amount}', items: '{count} items', itemsOne: '1 item', updated: 'Cart updated', open: 'Open cart', drawerTitle: 'Your cart', viewCart: 'View cart', drawerEmpty: 'Nothing here yet', justAdded: 'Just added',
  },
  checkout: {
    title: 'Checkout', address: 'Delivery address', chooseAddress: 'Choose an address', newAddress: 'Add a new address', payment: 'Payment', cod: 'Cash on delivery', codText: 'Pay the courier when your order arrives.',
    notes: 'Notes for the courier (optional)', place: 'Place order', placing: 'Placing your order', total: 'Total to pay', delivery: 'Delivery to {area}', pickArea: 'Pick an address to see the delivery fee',
    totalChanged: 'The total changed. Review the new total and place the order again.', minOrder: 'The minimum order is {amount}', emptyCart: 'Your cart is empty', noAddresses: 'Add a delivery address to continue',
    buyNow: 'Buying now', failed: 'We could not place your order. Nothing was charged. Please try again.', placed: 'Order placed', summary: 'Your items',
  },
  orders: {
    title: 'My orders', empty: 'No orders yet', emptyText: 'When you place an order it shows up here.', active: 'Active', closed: 'Past', number: 'Order {number}', placedOn: 'Placed {date}', items: '{count} items',
    total: 'Total', view: 'View order', cancel: 'Cancel order', cancelConfirm: 'Cancel this order?', cancelText: 'This cannot be undone.', keep: 'Keep order', cancelled: 'Your order was cancelled', cancelFailed: 'This order can no longer be cancelled',
    tracking: 'Order tracking', delivery: 'Delivery address', payment: 'Payment', subtotal: 'Subtotal', deliveryFee: 'Delivery', thanks: 'Thank you! Your order is on its way to being prepared.', back: 'Back to orders',
    status: {
      RECEIVED: 'Order received', CONFIRMED: 'Confirmed', PREPARING: 'Being prepared', ON_THE_WAY: 'On the way', DELIVERED: 'Delivered', CANCELLED: 'Cancelled', REJECTED: 'Could not be accepted',
      DELIVERY_FAILED: 'Delivery attempt failed', RETURNED: 'Returned', REFUNDED: 'Refunded',
    },
    notFound: 'Order not found',
  },
  account: {
    title: 'My account', profile: 'Profile', save: 'Save changes', saved: 'Saved', phone: 'Mobile number', addresses: 'Addresses', addressesText: 'Where should we deliver?', addAddress: 'Add address', editAddress: 'Edit address',
    emptyAddresses: 'No saved addresses', emptyAddressesText: 'Add one to check out faster.', label: 'Label', city: 'City', area: 'Area', street: 'Street', building: 'Building', apartment: 'Apartment', recipient: 'Recipient name', notes: 'Notes', makeDefault: 'Make default', isDefault: 'Default',
    delete: 'Delete', deleteConfirm: 'Delete this address?', deleted: 'Address deleted', addressSaved: 'Address saved', limit: 'You can save up to {max} addresses', quick: 'Quick links', cancel: 'Cancel', chooseCity: 'Choose a city', chooseArea: 'Choose an area',
    required: 'This field is required', loadingAreas: 'Loading areas',
  },
  wishlist: { title: 'Wishlist', empty: 'Your wishlist is empty', emptyText: 'Tap the heart on a product to save it for later.', remove: 'Remove', removed: 'Removed from your wishlist', },
  notifications: {
    title: 'Notifications', empty: 'No notifications', emptyText: 'Order updates and offers will appear here.', markAll: 'Mark all as read', unread: '{count} unread', markRead: 'Mark as read', allRead: 'All caught up',
  },
  reviews: { title: 'My reviews', empty: 'No reviews yet', emptyText: 'Review the products you bought to help other pet parents.', edit: 'Edit', forProduct: 'Review for {name}', unavailable: 'This product is no longer available', },
  chrome: { announcement: 'Cash on delivery, delivered to your door', brandHome: '{name}: home', close: 'Close', },
  pages: { title: 'Information', notFound: 'Page not found', footer: 'Information', unsafeLink: 'Link removed' },
  footer: { rights: 'All rights reserved', shop: 'Shop', help: 'Help', tagline: 'Everything for the pets you love.' },
  states: {
    notFoundTitle: 'We could not find that page', notFoundText: 'It may have moved or never existed.', home: 'Back to home', offline: 'You are offline', offlineText: 'Check your connection. We will reconnect automatically.',
    back: 'You are back online', maintenanceTitle: 'We will be right back', maintenanceText: 'The store is being updated. Please try again in a few minutes.', errorTitle: 'Something went wrong', errorText: 'Please try again.',
    newVersion: 'A new version of the store is available', reload: 'Reload', dismiss: 'Dismiss', loginFailed: 'We could not verify you', rateLimited: 'Too many attempts. Please wait a moment.', network: 'We could not reach the server. Check your connection.',
    sessionExpired: 'Your session expired. Please sign in again.', close: 'Close',
  },
  errors: {
    OTP_INVALID: 'That code is not right', OTP_EXPIRED: 'That code expired. Request a new one.', OTP_HOURLY_LIMIT_REACHED: 'Too many codes requested. Try again later.',
    OTP_RESEND_TOO_SOON: 'Please wait before requesting a new code', OTP_BLOCKED: 'Too many wrong codes. Try again in 15 minutes.', OTP_DELIVERY_FAILED: 'We could not send the code. Try again shortly.',
    VALIDATION_FAILED: 'Please check the highlighted fields', CART_EMPTY: 'Your cart is empty', ORDER_MIN_VALUE_NOT_MET: 'Your cart is below the minimum order',
    ORDER_TOTAL_CHANGED: 'The total changed. Review it and try again.', ORDER_CANNOT_CANCEL: 'This order can no longer be cancelled', ORDER_STATE_CHANGED: 'This order was just updated. Reloaded the latest status.',
    CART_QUANTITY_LIMIT: 'That is more than you can add of this item', LOCATION_INVALID: 'That area is not available', ADDRESS_LIMIT_REACHED: 'You reached the address limit',
    SEARCH_UNAVAILABLE: 'Search is temporarily unavailable', UNKNOWN: 'Something went wrong. Please try again.',
  },
};

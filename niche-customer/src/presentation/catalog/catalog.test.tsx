import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseFilters } from '../../domain/catalog-query';
import { parseReviewFilters } from '../../domain/review-query';
import type { Product } from '../../domain/types';
import { categories, productDetail, products } from '../../mocks/fixtures';
import { seedReviews } from '../../mocks/fixtures-shop';
import { router } from '../../testing/navigation';
import { failWith, renderApp } from '../../testing/render';
import { flush, user } from '../../testing/user';
import { Gallery } from '../product/Gallery';
import { ProductPurchase } from '../product/ProductPurchase';
import { ReviewForm } from '../product/ReviewForm';
import { ReviewsSection } from '../product/ReviewsSection';
import { CatalogView } from './CatalogView';

const detail = (slug = products[0]?.slug as string) => productDetail(slug) as Product;
const meta = (over = {}) => ({ page: 1, limit: 12, total: 24, totalPages: 2, ...over });

describe('CatalogView', () => {
  it('marks "all" as current when no category is active', () => {
    renderApp(<CatalogView locale="en" path="/en/products" filters={parseFilters({})} items={products.slice(0, 1)} meta={meta()} categories={categories} />);
    expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
  });

  it('renders chips, sorting, filters, items and pagination', () => {
    renderApp(<CatalogView locale="en" path="/en/products" filters={parseFilters({})} items={products.slice(0, 3)} meta={meta()} categories={categories} activeCategorySlug={categories[0]?.slug} />);
    expect(screen.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: categories[0]?.name.en as string })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Newest' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('link', { name: 'Price: low to high' })).toHaveAttribute('href', '/en/products?sort=price');
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/en/products?page=2');
    expect(screen.queryByRole('link', { name: 'Clear filters' })).toBeNull();
  });

  it('keeps search terms and sort in the filter form and offers to clear active filters', () => {
    const filters = parseFilters({ q: 'dog', sort: 'price', availability: 'in_stock', minPrice: '1', maxPrice: '9' });
    const { container, rerender } = renderApp(<CatalogView locale="en" path="/en/search" filters={filters} items={[]} meta={meta({ total: 0, totalPages: 0 })} />);
    expect(container.querySelector('input[name="q"]')).toHaveAttribute('value', 'dog');
    expect(container.querySelector('input[name="sort"]')).toHaveAttribute('value', 'price');
    expect(container.querySelector('details')).toHaveAttribute('open');
    expect(screen.getByText('No products match')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Clear filters' })).toHaveLength(2);
    rerender(<CatalogView locale="en" path="/en/search" filters={parseFilters({})} items={[]} meta={meta({ total: 0, totalPages: 0 })} empty={<p>custom empty</p>} />);
    expect(screen.getByText('custom empty')).toBeInTheDocument();
    rerender(<CatalogView locale="en" path="/en/search" filters={parseFilters({})} items={[]} meta={meta({ total: 0, totalPages: 0 })} />);
    expect(screen.queryByRole('link', { name: 'Clear filters' })).toBeNull();
  });
});

describe('Gallery', () => {
  it('switches images, resets when the images change and tolerates none', async () => {
    const images = detail().images;
    const { rerender, container } = render(<Gallery locale="en" name="N" images={images} />);
    const before = container.querySelector('.gallery__stage img')?.getAttribute('src');
    await user.click(screen.getByRole('button', { name: /Image 2 of/ }));
    expect(container.querySelector('.gallery__stage img')?.getAttribute('src')).not.toBe(before);
    rerender(<Gallery locale="en" name="N" images={images.slice(0, 1)} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.gallery__stage img')).not.toBeNull();
    rerender(<Gallery locale="en" name="N" images={[]} />);
    expect(container.querySelector('.gallery__empty')).not.toBeNull();
  });
});

describe('ProductPurchase', () => {
  it('sends guests to sign in for add to cart and buy now', async () => {
    renderApp(<ProductPurchase product={detail()} locale="en" />);
    await flush();
    await user.click(screen.getByRole('button', { name: 'Add to cart' }));
    expect(router.push).toHaveBeenCalledWith(expect.stringContaining('/en/login?next='));
    await user.click(screen.getByRole('button', { name: 'Buy now' }));
    expect(router.push).toHaveBeenLastCalledWith(expect.stringContaining('login?next=%2Fen%2Fcheckout%3FbuyNow%3D1'));
  });

  it('adds the chosen variant and quantity to the cart and refreshes the cart count', async () => {
    renderApp(<ProductPurchase product={detail()} locale="en" />, { signedIn: true });
    await flush();
    await user.click(screen.getByRole('radio', { name: /Grey · L/ }));
    await user.type(screen.getByLabelText('Quantity'), '2');
    await user.click(screen.getByRole('button', { name: 'Add to cart' }));
    await flush();
    expect(document.querySelector('.toast')).toHaveTextContent('Added to your cart');
    await user.click(screen.getByRole('button', { name: 'Buy now' }));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/en\/checkout\?buyNow=1&productId=.*&variantId=.*-v2&quantity=2$/));
  });

  it('shows an error when the cart refuses', async () => {
    renderApp(<ProductPurchase product={detail()} locale="en" />, { signedIn: true, overrides: { cart: { add: failWith('CART_QUANTITY_LIMIT') } } });
    await flush();
    await user.click(screen.getByRole('button', { name: 'Add to cart' }));
    await flush();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('shows sale pricing, rating and handles out-of-stock products and variants', () => {
    const sale = detail(products.find((p) => p.onSale)?.slug);
    const { rerender } = renderApp(<ProductPurchase product={sale} locale="ar" />);
    expect(document.querySelector('del')).not.toBeNull();
    const noVariants: Product = { ...detail(), variants: [], rating: { average: 0, count: 0 }, onSale: false };
    rerender(<ProductPurchase product={noVariants} locale="en" />);
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
    expect(document.querySelector('.variants')).toBeNull();
    rerender(<ProductPurchase product={{ ...detail(), inStock: false }} locale="en" />);
    expect(screen.queryByRole('button', { name: 'Add to cart' })).toBeNull();
    const allOut: Product = { ...detail(), variants: detail().variants.map((v) => ({ ...v, inStock: false })) };
    rerender(<ProductPurchase key="out" product={allOut} locale="en" />);
    expect(screen.getByText('Choose an option')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buy now' })).toBeDisabled();
    const unnamed: Product = { ...detail(), variants: [{ ...detail().variants[0], color: null, size: null, sku: 'SKU-1' } as Product['variants'][number]] };
    rerender(<ProductPurchase product={unnamed} locale="en" />);
    expect(screen.getAllByText('SKU-1').length).toBeGreaterThan(0);
  });

  it('shows the sticky buy bar only while the main actions are out of view', async () => {
    let callback: IntersectionObserverCallback = () => undefined;
    class Capture {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
    const original = globalThis.IntersectionObserver;
    Object.assign(globalThis, { IntersectionObserver: Capture });
    try {
      const { container } = renderApp(<ProductPurchase product={detail()} locale="en" />);
      const bar = container.querySelector('.buybar') as HTMLElement;
      expect(bar).toHaveAttribute('data-visible', 'false');
      act(() => callback([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
      expect(bar).toHaveAttribute('data-visible', 'true');
      act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
      expect(bar).toHaveAttribute('data-visible', 'false');
    } finally {
      Object.assign(globalThis, { IntersectionObserver: original });
    }
  });
});

describe('ReviewsSection and ReviewForm', () => {
  const data = (items = seedReviews('mock-product-1')) => ({ items, meta: meta({ total: items.length, totalPages: 2 }), summary: { average: 4.3, count: items.length, distribution: { 1: 0, 2: 1, 3: 1, 4: 2, 5: items.length - 4 } } });

  it('shows the summary, rating filters, sorting, reviews and pagination', () => {
    const filters = parseReviewFilters({ rrating: '5' });
    const { rerender } = renderApp(<ReviewsSection locale="en" path="/en/products/x" productId="mock-product-1" filters={filters} data={data()} />);
    expect(screen.getByRole('link', { name: '5 stars' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('link', { name: 'All ratings' })).toBeInTheDocument();
    expect(screen.getAllByText('Verified purchase').length).toBeGreaterThan(0);
    rerender(<ReviewsSection locale="en" path="/en/products/x" productId="mock-product-1" filters={parseReviewFilters({})} data={data()} />);
    expect(screen.queryByRole('link', { name: 'All ratings' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Highest rated' })).toBeInTheDocument();
    rerender(<ReviewsSection locale="en" path="/en/products/x" productId="mock-product-1" filters={parseReviewFilters({})} data={{ ...data([]), summary: { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } } }} />);
    expect(screen.getByText('No reviews yet')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Sort by' })).toBeNull();
    rerender(<ReviewsSection locale="en" path="/en/products/x" productId="mock-product-1" filters={parseReviewFilters({ rrating: '1' })} data={{ ...data([]), summary: { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } } }} />);
    expect(screen.getByRole('navigation', { name: 'Sort by' })).toBeInTheDocument();
  });

  it('hides the form from guests', async () => {
    renderApp(<ReviewForm locale="en" productId="mock-product-2" />);
    await flush();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('writes a new review and then edits it', async () => {
    renderApp(<ReviewForm locale="en" productId="mock-product-2" />, { signedIn: true });
    await flush();
    await user.click(await screen.findByRole('button', { name: 'Write a review' }));
    await user.click(screen.getByRole('radio', { name: '3 stars' }));
    await user.type(screen.getByLabelText('Your comment'), ' Nice ');
    await user.click(screen.getByRole('button', { name: 'Save review' }));
    await flush();
    expect(await screen.findByRole('button', { name: 'Edit your review' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit your review' }));
    expect(screen.getByRole('radio', { name: '3 stars' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Your comment')).toBeNull();
  });

  it('loads an existing review for editing and reports save failures', async () => {
    renderApp(<ReviewForm locale="en" productId="mock-product-1" />, { signedIn: true, overrides: { reviews: { save: failWith('REVIEW_NOT_ALLOWED', 403) } } });
    await flush();
    await user.click(await screen.findByRole('button', { name: 'Edit your review' }));
    expect(screen.getByLabelText('Your comment')).toHaveValue('Solid food.');
    await user.click(screen.getByRole('button', { name: 'Save review' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
  });

  it('still offers the form when the own review cannot be loaded', async () => {
    renderApp(<ReviewForm locale="en" productId="mock-product-1" />, { signedIn: true, overrides: { reviews: { forProduct: failWith('X', 500) } } });
    await flush();
    expect(screen.getByRole('button', { name: 'Write a review' })).toBeInTheDocument();
  });
});

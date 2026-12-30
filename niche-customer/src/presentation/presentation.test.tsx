import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultBrand } from '@niche/core';
import type { Banner, Category, Product, ProductCard } from '../domain/types';
import { renderApp } from '../testing/render';
import { Hero, ValueStrip } from './Hero';
import { CategoryTiles, ProductGrid, ProductGridSkeleton, ProductSection, SectionSkeleton } from './sections';
import { notFound } from '../testing/navigation';
import { alternates, breadcrumbJsonLd, jsonLdScript, organizationJsonLd, productJsonLd } from './seo';
import { date, money, productPath, toCardProps } from './view-models';

const media = { id: 'i', kind: 'image' as const, width: 1, height: 1, urls: { medium: '/m.png', large: '/l.png', thumb: '/t.png' } };
const card = (over: Partial<ProductCard> = {}): ProductCard => ({
  id: 'p1', slug: 'dog food', name: { ar: 'علف', en: 'Food' }, categoryId: 'c', inStock: true,
  price: 10000, salePrice: 8000, onSale: true, rating: { average: 4, count: 2 }, image: media, ...over,
});

describe('view models', () => {
  it('formats price, discount badge and stock', () => {
    const props = toCardProps(card(), 'en');
    expect(props).toMatchObject({ href: '/en/products/dog%20food', price: expect.stringContaining('8.000'), originalPrice: expect.stringContaining('10.000'), badge: '-20%', outOfStockLabel: null, imageUrl: '/m.png' });
    const plain = toCardProps(card({ onSale: false, inStock: false, image: null, salePrice: 10000 }), 'ar');
    expect(plain).toMatchObject({ originalPrice: null, badge: null, imageUrl: null, outOfStockLabel: 'نفدت الكمية' });
    expect(productPath('ar', 'x')).toBe('/ar/products/x');
    expect(money(1500, 'en')).toContain('1.500');
  });
});

describe('sections', () => {
  it('renders grid, skeleton, and each section state', () => {
    const { container, rerender } = renderApp(<ProductGrid products={[card()]} locale="en" />);
    expect(screen.getByRole('link', { name: 'Food' })).toHaveAttribute('href', '/en/products/dog%20food');
    rerender(<ProductGridSkeleton />);
    expect(container.querySelectorAll('li')).toHaveLength(4);
    rerender(<SectionSkeleton title="More" locale="en" count={3} />);
    expect(screen.getByRole('heading', { name: 'More' })).toBeInTheDocument();
    expect(container.querySelectorAll('li')).toHaveLength(3);
    expect(container.querySelector('[aria-busy="true"]')).toHaveAttribute('aria-label', 'Loading');
    rerender(<ProductGridSkeleton count={2} />);
    expect(container.querySelectorAll('li')).toHaveLength(2);
    rerender(<ProductSection id="x" title="Title" section={{ status: 'ok', data: [card()] }} locale="en" />);
    expect(screen.getByRole('heading', { name: 'Title' })).toBeInTheDocument();
    rerender(<ProductSection id="x" title="Title" section={{ status: 'empty' }} locale="en" />);
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument();
    rerender(<ProductSection id="x" title="Title" section={{ status: 'error' }} locale="en" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/en');
  });

  it('renders category tiles with and without images', () => {
    const base: Category = { id: 'c 1', slug: 's', name: { ar: 'كلاب', en: 'Dogs' }, description: { ar: '', en: '' }, image: media };
    const { container } = render(<CategoryTiles categories={[base, { ...base, id: 'c2', image: null }]} locale="en" />);
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/en/categories/s');
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });
});

describe('ValueStrip', () => {
  it('lists the three promises in the current language', () => {
    const { rerender } = render(<ValueStrip locale="en" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Pay on delivery')).toBeInTheDocument();
    rerender(<ValueStrip locale="ar" />);
    expect(screen.queryByText('Pay on delivery')).toBeNull();
  });
});

describe('Hero', () => {
  const banner: Banner = { id: 'b', title: { ar: 'عنوان', en: 'Title' }, subtitle: { ar: 'فرعي', en: 'Sub' }, image: media, ctaLabel: { ar: 'اذهب', en: 'Go' }, ctaLink: '/products' };

  it('uses the banner and keeps only same-site links', () => {
    const { rerender } = render(<Hero banner={banner} brand={defaultBrand} locale="en" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Title');
    expect(screen.getByRole('link', { name: 'Go' })).toHaveAttribute('href', '/en/products');
    rerender(<Hero banner={{ ...banner, ctaLink: 'javascript:alert(1)' }} brand={defaultBrand} locale="en" />);
    expect(screen.getByRole('link', { name: 'Go' })).toHaveAttribute('href', '/en/products');
    rerender(<Hero banner={{ ...banner, ctaLink: '//evil.com' }} brand={defaultBrand} locale="en" />);
    expect(screen.getByRole('link', { name: 'Go' })).not.toHaveAttribute('href', expect.stringContaining('evil'));
  });

  it('falls back to the brand without a banner or optional parts', () => {
    const { container, rerender } = render(<Hero banner={null} brand={defaultBrand} locale="ar" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(defaultBrand.name.ar);
    expect(screen.getByRole('link', { name: 'تسوّق الآن' })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    rerender(<Hero banner={{ ...banner, subtitle: null, ctaLabel: null }} brand={defaultBrand} locale="en" />);
    expect(screen.getByText(defaultBrand.tagline.en)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shop now' })).toBeInTheDocument();
  });
});

describe('seo and helpers', () => {
  it('builds Organization and BreadcrumbList data and formats dates', () => {
    expect(organizationJsonLd(defaultBrand, 'en', 'https://s.test')).toMatchObject({ '@type': 'Organization', url: 'https://s.test/en' });
    expect(breadcrumbJsonLd([{ name: 'A', url: 'u' }]).itemListElement[0]).toMatchObject({ position: 1, name: 'A', item: 'u' });
    expect(date('2026-01-05T10:00:00.000Z', 'en', true)).toContain('2026');
    expect(() => notFound()).toThrow('NEXT_NOT_FOUND');
  });

  it('builds hreflang alternates', () => {
    expect(alternates('https://s.test', 'en', '/products')).toEqual({
      canonical: 'https://s.test/en/products',
      languages: { ar: 'https://s.test/ar/products', en: 'https://s.test/en/products', 'x-default': 'https://s.test/ar/products' },
    });
  });

  it('builds Product JSON-LD in JOD and escapes script-breaking text', () => {
    const product = { id: 'p', slug: 's', name: { ar: 'ا', en: '</script><b>' }, description: { ar: 'و', en: 'd' }, salePrice: 8000, inStock: false, rating: { average: 4, count: 3 } } as Product;
    const data = productJsonLd(product, 'en', 'https://s.test', '/i.png', 'JOD');
    expect(data).toMatchObject({ image: '/i.png', offers: { price: '8.000', priceCurrency: 'JOD', availability: 'https://schema.org/OutOfStock' }, aggregateRating: { reviewCount: 3 } });
    expect(jsonLdScript(data)).not.toContain('</script>');
    const bare = productJsonLd({ ...product, inStock: true, rating: { average: 0, count: 0 } }, 'ar', 'https://s.test', null, 'JOD');
    expect(bare).not.toHaveProperty('image');
    expect(bare).not.toHaveProperty('aggregateRating');
    expect(bare.offers.availability).toBe('https://schema.org/InStock');
  });
});

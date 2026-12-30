'use client';

import { useEffect, useState } from 'react';
import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import { imageUrl } from '../../domain/media';
import type { Media } from '../../domain/types';

export function Gallery({ locale, name, images }: { locale: Locale; name: string; images: Media[] }) {
  const [index, setIndex] = useState(0);
  const key = images.map((m) => m.id).join('|');
  useEffect(() => setIndex(0), [key]);
  const current = images[Math.min(index, images.length - 1)];
  const medium = imageUrl(current, 'medium');
  const large = imageUrl(current, 'large');
  const src = medium ?? large;
  const srcSet = medium && large && medium !== large ? `${medium} 900w, ${large} 1600w` : undefined;

  return (
    <div className="gallery" role="group" aria-label={translate(locale, 'product.gallery')}>
      <div className="gallery__stage">{src ? <img key={current?.id} src={src} srcSet={srcSet} sizes="(min-width: 64rem) 50vw, 100vw" alt={name} fetchPriority="high" /> : <div className="gallery__empty" />}</div>
      {images.length > 1 ? (
        <ul className="gallery__thumbs">
          {images.map((media, i) => (
            <li key={media.id}>
              <button type="button" aria-pressed={i === index} aria-label={translate(locale, 'product.image', { n: i + 1, total: images.length })} onClick={() => setIndex(i)}>
                <img src={imageUrl(media, 'thumb') as string} alt="" decoding="async" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

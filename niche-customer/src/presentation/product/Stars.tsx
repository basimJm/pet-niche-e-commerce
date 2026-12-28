import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import { filledStars } from '../../domain/product';
import { StarIcon } from '../icons';

export function Stars({ locale, average }: { locale: Locale; average: number }) {
  const filled = filledStars(average);
  return (
    <span className="stars" role="img" aria-label={translate(locale, 'product.rating', { average })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} className={n <= filled ? 'stars__on' : 'stars__off'} />
      ))}
    </span>
  );
}

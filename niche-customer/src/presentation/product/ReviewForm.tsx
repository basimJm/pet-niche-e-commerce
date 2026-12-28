'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '@niche/core';
import { Button } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import type { OwnReview } from '../../domain/types';
import { FormError, TextAreaField } from '../forms/fields';
import { useAuth, useServices, useToast } from '../providers/AppProviders';

/** Signed-in customers write or edit their own review. The API decides who may review (e.g. purchase required). */
export function ReviewForm({ locale, productId }: { locale: Locale; productId: string }) {
  const { reviews } = useServices();
  const auth = useAuth();
  const toast = useToast();
  const [mine, setMine] = useState<OwnReview | null>(null);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signedIn = auth.status === 'authed';

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    reviews
      .forProduct(productId)
      .then((review) => {
        if (!live || !review) return;
        setMine(review);
        setRating(review.rating);
        setComment(review.comment);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [signedIn, reviews, productId]);

  if (!signedIn) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = await reviews.save(productId, { rating, comment: comment.trim() });
      setMine(saved);
      setOpen(false);
      toast(translate(locale, 'product.reviewSaved'));
    } catch (e) {
      setError(errorMessage(locale, e));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>{translate(locale, mine ? 'product.editReview' : 'product.writeReview')}</Button>
    );
  }

  return (
    <form className="form review-form" onSubmit={submit} data-dirty="true">
      <fieldset className="rating-input">
        <legend>{translate(locale, 'product.yourRating')}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
            <span>{translate(locale, 'product.stars', { n })}</span>
          </label>
        ))}
      </fieldset>
      <TextAreaField label={translate(locale, 'product.yourComment')} value={comment} rows={3} onChange={(e) => setComment(e.target.value)} />
      <FormError message={error} />
      <div className="form__actions">
        <Button type="submit" variant="primary" disabled={busy}>
          {translate(locale, 'product.submitReview')}
        </Button>
        <Button onClick={() => setOpen(false)}>{translate(locale, 'account.cancel')}</Button>
      </div>
    </form>
  );
}

'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@niche/ui';
import { rangeIsValid, type DateRange } from '../../domain/range';
import { useLocale } from '../context';

/** From/to date inputs with an Apply button; only valid ranges are passed on. */
export function RangeForm({ value, onApply }: { value: DateRange; onApply: (range: DateRange) => void }) {
  const { t } = useLocale();
  const [draft, setDraft] = useState(value);
  const valid = rangeIsValid(draft);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) onApply(draft);
  };
  return (
    <form className="toolbar toolbar--range" onSubmit={submit} aria-label={t('admin.common.dateRange')}>
      <label className="toolbar__filter">
        <span>{t('admin.common.from')}</span>
        <input type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
      </label>
      <label className="toolbar__filter">
        <span>{t('admin.common.to')}</span>
        <input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
      </label>
      <Button type="submit" variant="primary" disabled={!valid}>
        {t('admin.common.apply')}
      </Button>
    </form>
  );
}

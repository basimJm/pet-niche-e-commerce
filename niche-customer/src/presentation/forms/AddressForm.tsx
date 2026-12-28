'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, type Locale } from '@niche/core';
import { Button } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import type { Address, AddressInput, Area, City } from '../../domain/types';
import { useServices } from '../providers/AppProviders';
import { FormError, SelectField, TextAreaField, TextField } from './fields';

export interface AddressFormProps {
  locale: Locale;
  /** `registration` asks only for where to deliver; `full` also asks for label, recipient and notes. */
  mode: 'registration' | 'full';
  initial?: Partial<Address>;
  submitLabel: string;
  onSubmit(value: AddressInput): Promise<void>;
  onCancel?: () => void;
}

const clean = (value: string): string | undefined => value.trim() || undefined;

export function AddressForm({ locale, mode, initial, submitLabel, onSubmit, onCancel }: AddressFormProps) {
  const { addresses } = useServices();
  const [cities, setCities] = useState<City[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [cityId, setCityId] = useState(initial?.cityId ?? '');
  const [areaId, setAreaId] = useState(initial?.areaId ?? '');
  const [fields, setFields] = useState({
    label: initial?.label ?? '',
    recipientName: initial?.recipientName ?? '',
    phone: initial?.phone ?? '',
    street: initial?.street ?? '',
    building: initial?.building ?? '',
    apartment: initial?.apartment ?? '',
    deliveryNotes: initial?.deliveryNotes ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const required = translate(locale, 'account.required');

  useEffect(() => {
    let live = true;
    addresses.cities().then((list) => live && setCities(list)).catch((error) => live && setFormError(errorMessage(locale, error)));
    return () => {
      live = false;
    };
  }, [addresses, locale]);

  useEffect(() => {
    if (!cityId) return setAreas([]);
    let live = true;
    addresses.areas(cityId).then((list) => live && setAreas(list)).catch((error) => live && setFormError(errorMessage(locale, error)));
    return () => {
      live = false;
    };
  }, [addresses, cityId, locale]);

  const set = (key: keyof typeof fields) => (value: string) => {
    setDirty(true);
    setFields((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!cityId) next.cityId = required;
    if (!areaId) next.areaId = required;
    if (!fields.street.trim()) next.street = required;
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      await onSubmit({
        cityId,
        areaId,
        street: fields.street.trim(),
        building: clean(fields.building),
        apartment: clean(fields.apartment),
        ...(mode === 'full' ? { label: clean(fields.label), recipientName: clean(fields.recipientName), phone: clean(fields.phone), deliveryNotes: clean(fields.deliveryNotes) } : {}),
      });
      setDirty(false);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') setErrors(error.fieldErrors());
      setFormError(errorMessage(locale, error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate data-dirty={dirty ? 'true' : undefined}>
      {mode === 'full' ? <TextField label={translate(locale, 'account.label')} value={fields.label} onChange={(e) => set('label')(e.target.value)} maxLength={40} /> : null}
      {mode === 'full' ? <TextField label={translate(locale, 'account.recipient')} value={fields.recipientName} onChange={(e) => set('recipientName')(e.target.value)} autoComplete="name" /> : null}
      <div className="form__row">
        <SelectField
          label={translate(locale, 'account.city')}
          value={cityId}
          error={errors.cityId}
          onChange={(e) => {
            setDirty(true);
            setCityId(e.target.value);
            setAreaId('');
          }}
        >
          <option value="">{translate(locale, 'account.chooseCity')}</option>
          {cities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name[locale]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={translate(locale, 'account.area')}
          value={areaId}
          error={errors.areaId}
          disabled={!cityId}
          onChange={(e) => {
            setDirty(true);
            setAreaId(e.target.value);
          }}
        >
          <option value="">{translate(locale, 'account.chooseArea')}</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name[locale]}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField label={translate(locale, 'account.street')} value={fields.street} error={errors.street} onChange={(e) => set('street')(e.target.value)} autoComplete="street-address" />
      <div className="form__row">
        <TextField label={translate(locale, 'account.building')} value={fields.building} onChange={(e) => set('building')(e.target.value)} />
        <TextField label={translate(locale, 'account.apartment')} value={fields.apartment} onChange={(e) => set('apartment')(e.target.value)} />
      </div>
      {mode === 'full' ? <TextAreaField label={translate(locale, 'checkout.notes')} value={fields.deliveryNotes} onChange={(e) => set('deliveryNotes')(e.target.value)} rows={2} /> : null}
      <FormError message={formError} />
      <div className="form__actions">
        <Button type="submit" variant="primary" disabled={busy}>
          {submitLabel}
        </Button>
        {onCancel ? <Button onClick={onCancel}>{translate(locale, 'account.cancel')}</Button> : null}
      </div>
    </form>
  );
}

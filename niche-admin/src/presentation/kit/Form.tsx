'use client';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { isApiError } from '@niche/core';
import { Button } from '@niche/ui';
import { renderMarkdown } from '../../domain/markdown';
import { getPath, isLocalizedKind, setPath, toBody, toValues, validateForm, type FieldSpec, type Values } from '../../domain/form';
import { config } from '../../infrastructure/config';
import { useLocale } from '../context';
import { Modal } from './Modal';
import { useErrorText } from './states';

export interface FormState {
  values: Values;
  errors: Record<string, string>;
  set: (path: string, value: unknown) => void;
  /** Validates, then runs `submit` with the request body; server field errors are mapped back onto the fields. */
  submit: (mode: 'create' | 'update', send: (body: Values) => Promise<void>) => Promise<void>;
  busy: boolean;
  formError: string | null;
}

export function useForm(fields: FieldSpec[], row: Values | null): FormState {
  const { t } = useLocale();
  const errorText = useErrorText();
  const [values, setValues] = useState<Values>(() => toValues(fields, row, config.currencyFractionDigits));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (path: string, value: unknown) => setValues((current) => setPath(current, path, value));
  const submit: FormState['submit'] = async (mode, send) => {
    const broken = validateForm(fields, values);
    const local = Object.fromEntries(Object.entries(broken).map(([path, code]) => [path, t(`admin.common.${code}`)]));
    setErrors(local);
    setFormError(null);
    if (Object.keys(local).length > 0) return;
    setBusy(true);
    try {
      await send(toBody(fields, values, mode));
    } catch (error) {
      const mapped = isApiError(error) ? error.fieldErrors() : {};
      setErrors(mapped);
      // A server message about something the form does not show (e.g. "variants") would otherwise vanish.
      const shown = new Set(fields.flatMap((field) => (isLocalizedKind(field.kind) ? [`${field.name}.ar`, `${field.name}.en`] : [field.name])));
      const hidden = Object.entries(mapped).find(([path]) => !shown.has(path));
      if (Object.keys(mapped).length === 0) setFormError(errorText(error));
      else if (hidden) setFormError(hidden[1]);
    } finally {
      setBusy(false);
    }
  };
  return { values, errors, set, submit, busy, formError };
}

function MarkdownPane({ id, value, onChange, label, error, lang }: { id: string; value: string; onChange: (next: string) => void; label: string; error?: string | undefined; lang: 'ar' | 'en' }) {
  const { t } = useLocale();
  const [preview, setPreview] = useState(false);
  return (
    <div className="field__md">
      <div className="field__md-bar">
        <span id={`${id}-label`}>{label}</span>
        <button type="button" className="link-button" aria-pressed={preview} onClick={() => setPreview(!preview)}>
          {t('admin.common.preview')}
        </button>
      </div>
      {preview ? (
        <div className="markdown" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} aria-label={`${label} ${t('admin.common.preview')}`}>
          {renderMarkdown(value)}
        </div>
      ) : (
        <textarea id={id} aria-labelledby={`${id}-label`} rows={8} value={value} lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} aria-invalid={error ? true : undefined} onChange={(event) => onChange(event.target.value)} />
      )}
    </div>
  );
}

function Control({ field, form, id }: { field: FieldSpec; form: FormState; id: string }) {
  const { t } = useLocale();
  const value = getPath(form.values, field.name);
  const error = form.errors[field.name];
  const common = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-error` : undefined };
  if (isLocalizedKind(field.kind)) {
    return (
      <div className="field__pair">
        {(['ar', 'en'] as const).map((lang) => {
          const path = `${field.name}.${lang}`;
          const pairError = form.errors[path];
          const label = t(lang === 'ar' ? 'admin.common.arabic' : 'admin.common.english');
          const onChange = (next: string) => form.set(path, next);
          const text = String(getPath(form.values, path));
          return (
            <div key={lang} className="field__lang">
              {field.kind === 'markdown' ? (
                <MarkdownPane id={`${id}-${lang}`} value={text} onChange={onChange} label={label} error={pairError} lang={lang} />
              ) : (
                <>
                  <label htmlFor={`${id}-${lang}`}>{label}</label>
                  {field.kind === 'localizedArea' ? (
                    <textarea id={`${id}-${lang}`} rows={3} value={text} lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} aria-invalid={pairError ? true : undefined} onChange={(event) => onChange(event.target.value)} />
                  ) : (
                    <input id={`${id}-${lang}`} type="text" value={text} lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} aria-invalid={pairError ? true : undefined} onChange={(event) => onChange(event.target.value)} />
                  )}
                </>
              )}
              {pairError ? (
                <p className="field__error" role="alert">
                  {pairError}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }
  if (field.kind === 'textarea') return <textarea {...common} rows={3} value={String(value)} onChange={(event) => form.set(field.name, event.target.value)} />;
  if (field.kind === 'select') {
    return (
      <select {...common} value={String(value)} onChange={(event) => form.set(field.name, event.target.value)}>
        <option value="">{t('admin.common.none')}</option>
        {(field.options ?? []).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  if (field.kind === 'checkbox') return <input {...common} type="checkbox" checked={Boolean(value)} onChange={(event) => form.set(field.name, event.target.checked)} />;
  const type = { number: 'number', money: 'number', email: 'email', tel: 'tel', password: 'password', datetime: 'datetime-local' }[field.kind as string] ?? 'text';
  const step = field.kind === 'money' ? 1 / 10 ** config.currencyFractionDigits : undefined;
  return <input {...common} type={type} step={step} min={field.rule?.min} max={field.rule?.max} inputMode={field.kind === 'tel' ? 'tel' : undefined} dir={field.kind === 'email' || field.kind === 'tel' ? 'ltr' : undefined} value={String(value)} onChange={(event) => form.set(field.name, event.target.value)} />;
}

export function FormFields({ fields, form, mode }: { fields: FieldSpec[]; form: FormState; mode: 'create' | 'update' }): ReactNode {
  const { t } = useLocale();
  const base = useId();
  return fields
    .filter((field) => !(field.createOnly && mode === 'update'))
    .map((field) => {
      const id = `${base}-${field.name}`;
      const error = form.errors[field.name];
      const pair = isLocalizedKind(field.kind);
      return (
        <div key={field.name} className="field" data-kind={field.kind}>
          {pair ? <span className="field__label">{t(field.label)}</span> : <label htmlFor={id}>{t(field.label)}{field.rule?.required ? <span aria-hidden="true"> *</span> : null}</label>}
          <Control field={field} form={form} id={id} />
          {field.hint ? <p className="field__hint">{t(field.hint)}</p> : null}
          {error ? (
            <p id={`${id}-error`} className="field__error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      );
    });
}

export interface FormDialogProps {
  title: string;
  fields: FieldSpec[];
  row?: Values | null;
  mode?: 'create' | 'update';
  message?: string;
  submitLabel?: string;
  danger?: boolean;
  onSubmit: (body: Values) => Promise<void>;
  onClose: () => void;
}

/** One modal for every action: confirmations (no fields), a required reason, or a whole entity form. */
export function FormDialog({ title, fields, row = null, mode = 'create', message, submitLabel, danger = false, onSubmit, onClose }: FormDialogProps) {
  const { t } = useLocale();
  const form = useForm(fields, row);
  const onFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void form.submit(mode, async (body) => {
      await onSubmit(body);
      onClose();
    });
  };
  return (
    <Modal title={title} onClose={onClose} wide={fields.length > 3}>
      <form className="modal__body" onSubmit={onFormSubmit} noValidate>
        {message ? <p>{message}</p> : null}
        <FormFields fields={fields} form={form} mode={mode} />
        {form.formError ? (
          <p className="field__error" role="alert">
            {form.formError}
          </p>
        ) : null}
        <footer className="modal__foot">
          <Button type="button" onClick={onClose}>
            {t('admin.common.cancel')}
          </Button>
          <Button type="submit" variant="primary" data-danger={danger || undefined} disabled={form.busy}>
            {form.busy ? t('admin.common.saving') : (submitLabel ?? t('admin.common.confirm'))}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

/** A form that lives on the page (notes, settings, one record) instead of in a dialog. */
export function InlineForm({ fields, row = null, mode = 'update', onSubmit, label }: { fields: FieldSpec[]; row?: Values | null; mode?: 'create' | 'update'; onSubmit: (body: Values) => Promise<void>; label?: string }) {
  const { t } = useLocale();
  const form = useForm(fields, row);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit(mode, onSubmit);
      }}
    >
      <FormFields fields={fields} form={form} mode={mode} />
      {form.formError ? (
        <p className="field__error" role="alert">
          {form.formError}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={form.busy}>
        {form.busy ? t('admin.common.saving') : (label ?? t('admin.common.save'))}
      </Button>
    </form>
  );
}

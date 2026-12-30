import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { useId } from 'react';
import { Icon } from './icons';

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

export function Tag({ tone = 'neutral', dot = false, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className="ui-tag" data-tone={tone} data-dot={dot}>
      {children}
    </span>
  );
}

export function Panel({ children, flat = false, as: Tag = 'div' }: { children: ReactNode; flat?: boolean; as?: 'div' | 'section' | 'aside' | 'article' }) {
  return (
    <Tag className="ui-panel" data-flat={flat}>
      {children}
    </Tag>
  );
}

export function Price({ value, original, size = 'md' }: { value: string; original?: string | null; size?: 'md' | 'lg' }) {
  return (
    <p className="ui-price" data-size={size}>
      <span>{value}</span>
      {original ? <del>{original}</del> : null}
    </p>
  );
}

/** `value` is 0..5; the label (for example "4.5 out of 5") comes from the app's translations. */
export function Rating({ value, label, count }: { value: number; label: string; count?: number }) {
  return (
    <span className="ui-rating" role="img" aria-label={label}>
      <Icon name="star" size={16} />
      <span aria-hidden="true">{value.toFixed(1)}</span>
      {count === undefined ? null : <span aria-hidden="true">({count})</span>}
    </span>
  );
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  decreaseLabel,
  increaseLabel,
}: {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  return (
    <div className="ui-stepper">
      <button type="button" aria-label={decreaseLabel} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Icon name="minus" size={16} />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={increaseLabel} disabled={max !== undefined && value >= max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}

export function Section({ eyebrow, title, action, children }: { eyebrow?: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ui-section">
      <div className="ui-section__head">
        <div>
          {eyebrow ? <p className="ui-eyebrow">{eyebrow}</p> : null}
          <h2 className="ui-section__title">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

function describedBy(id: string, hint?: string, error?: string) {
  return [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
}

function FieldShell({ id, label, hint, error, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint ? (
        <p className="ui-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="ui-field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input {...props} id={id} className="ui-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} />
    </FieldShell>
  );
}

export function TextAreaField({ label, hint, error, ...props }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <textarea {...props} id={id} className="ui-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} />
    </FieldShell>
  );
}

export function SelectField({ label, hint, error, children, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select {...props} id={id} className="ui-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)}>
        {children}
      </select>
    </FieldShell>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="ui-page-header">
      <div>
        <h1 className="ui-page-header__title">{title}</h1>
        {description ? <p className="ui-muted">{description}</p> : null}
      </div>
      {actions ? <div className="ui-page-header__actions">{actions}</div> : null}
    </header>
  );
}

export function Stat({ label, value, delta, trend }: { label: string; value: string; delta?: string; trend?: 'up' | 'down' }) {
  return (
    <div className="ui-stat">
      <span className="ui-stat__label">{label}</span>
      <span className="ui-stat__value">{value}</span>
      {delta ? (
        <span className="ui-stat__delta" data-tone={trend}>
          {delta}
        </span>
      ) : null}
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('');
  return (
    <span className="ui-avatar" aria-hidden="true">
      {initials}
    </span>
  );
}

export function Timeline({ items }: { items: { id: string; title: string; time?: string; text?: string }[] }) {
  return (
    <ol className="ui-timeline">
      {items.map((item) => (
        <li key={item.id}>
          <p>
            <strong>{item.title}</strong>
          </p>
          {item.time ? <p className="ui-muted">{item.time}</p> : null}
          {item.text ? <p>{item.text}</p> : null}
        </li>
      ))}
    </ol>
  );
}

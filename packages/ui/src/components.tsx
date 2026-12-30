import { Icon } from './icons';
import { Price, Tag } from './primitives';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonStyleProps {
  variant?: Variant;
  size?: Size;
  block?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  block = false,
  loading = false,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & ButtonStyleProps & { loading?: boolean }) {
  return (
    <button
      type="button"
      data-variant={variant}
      data-size={size}
      data-block={block}
      aria-busy={loading || undefined}
      disabled={props.disabled || loading}
      {...props}
      className={`ui-button ${props.className ?? ''}`.trim()}
    >
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/** Renders a framework router link when `LinkComponent` is given, otherwise a plain anchor. */
export type LinkComponent = ComponentType<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>;

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  block = false,
  LinkComponent: Link = 'a' as unknown as LinkComponent,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & ButtonStyleProps & { LinkComponent?: LinkComponent; href: string }) {
  return <Link data-variant={variant} data-size={size} data-block={block} {...props} className={`ui-button ${props.className ?? ''}`.trim()} />;
}

export function SkipLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="ui-skip-link" href={href}>
      {children}
    </a>
  );
}

export function Container({ children, as: Tag = 'div', bleed = false }: { children: ReactNode; as?: 'div' | 'section' | 'main' | 'header' | 'footer'; bleed?: boolean }) {
  return (
    <Tag className="ui-container" data-bleed={bleed}>
      {children}
    </Tag>
  );
}

export function Skeleton({ width, height }: { width?: string; height?: string }) {
  return <div className="ui-skeleton" aria-hidden="true" style={{ width, height }} />;
}

export interface ProductCardProps {
  href: string;
  name: string;
  imageUrl: string | null;
  /** Shown on hover, focus and press; the card falls back to the first photo when absent. */
  secondImageUrl?: string | null;
  imageAlt: string;
  price: string;
  originalPrice?: string | null;
  badge?: string | null;
  meta?: string | null;
  outOfStockLabel?: string | null;
  LinkComponent?: LinkComponent;
  cornerAction?: ReactNode;
  /** Quick action (for example add to cart); slides up on hover and is always visible on touch. */
  quickAction?: ReactNode;
}

export function ProductCard({
  href,
  name,
  imageUrl,
  secondImageUrl,
  imageAlt,
  price,
  originalPrice,
  badge,
  meta,
  outOfStockLabel,
  LinkComponent: Link = 'a' as unknown as LinkComponent,
  cornerAction,
  quickAction,
}: ProductCardProps) {
  return (
    <article className="ui-card" data-sold-out={outOfStockLabel ? 'true' : undefined}>
      <div className="ui-card__media">
        {/* Plain img keeps the package framework-free; apps pass optimized URLs. */}
        {imageUrl ? <img className="ui-card__img" src={imageUrl} alt={imageAlt} loading="lazy" decoding="async" /> : null}
        {secondImageUrl ? <img className="ui-card__img ui-card__img--second" src={secondImageUrl} alt="" loading="lazy" decoding="async" /> : null}
        {badge || outOfStockLabel ? (
          <div className="ui-card__badges">
            {badge ? <Tag tone="accent">{badge}</Tag> : null}
            {outOfStockLabel ? <Tag>{outOfStockLabel}</Tag> : null}
          </div>
        ) : null}
        {cornerAction ? <div className="ui-card__corner">{cornerAction}</div> : null}
        {quickAction ? <div className="ui-card__quick">{quickAction}</div> : null}
      </div>
      <div className="ui-card__body">
        <h3 className="ui-card__title">
          <Link href={href}>{name}</Link>
        </h3>
        {meta ? <p className="ui-card__meta">{meta}</p> : null}
        <Price value={price} original={originalPrice} />
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="ui-card" aria-hidden="true">
      <div className="ui-card__media ui-skeleton" />
      <div className="ui-card__body">
        <Skeleton width="75%" height="1.1rem" />
        <Skeleton width="35%" height="1rem" />
      </div>
    </div>
  );
}

export interface StateProps {
  kind: 'empty' | 'error' | 'success';
  title: string;
  text?: string;
  action?: ReactNode;
}

const STATE_ICON = { empty: 'package', error: 'alert', success: 'check' } as const;

export function StateMessage({ kind, title, text, action }: StateProps) {
  return (
    <div className="ui-state" data-kind={kind} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="ui-state__icon">
        <Icon name={STATE_ICON[kind]} size={28} />
      </span>
      <p className="ui-state__title">{title}</p>
      {text ? <p className="ui-state__text">{text}</p> : null}
      {action}
    </div>
  );
}

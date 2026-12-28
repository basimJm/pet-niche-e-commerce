import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';

type Variant = 'primary' | 'secondary';

export function Button({ variant = 'secondary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" data-variant={variant} {...props} className={`ui-button ${props.className ?? ''}`.trim()} />;
}

/** Renders a framework router link when `LinkComponent` is given, otherwise a plain anchor. */
export type LinkComponent = ComponentType<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>;

export function ButtonLink({
  variant = 'secondary',
  LinkComponent: Link = 'a' as unknown as LinkComponent,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; LinkComponent?: LinkComponent; href: string }) {
  return <Link data-variant={variant} {...props} className={`ui-button ${props.className ?? ''}`.trim()} />;
}

export function SkipLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="ui-skip-link" href={href}>
      {children}
    </a>
  );
}

export function Container({ children, as: Tag = 'div' }: { children: ReactNode; as?: 'div' | 'section' | 'main' | 'header' | 'footer' }) {
  return <Tag className="ui-container">{children}</Tag>;
}

export function Skeleton({ width, height }: { width?: string; height?: string }) {
  return <div className="ui-skeleton" aria-hidden="true" style={{ width, height }} />;
}

export interface ProductCardProps {
  href: string;
  name: string;
  imageUrl: string | null;
  imageAlt: string;
  price: string;
  originalPrice?: string | null;
  badge?: string | null;
  outOfStockLabel?: string | null;
  LinkComponent?: LinkComponent;
  cornerAction?: ReactNode;
}

export function ProductCard({ href, name, imageUrl, imageAlt, price, originalPrice, badge, outOfStockLabel, LinkComponent: Link = 'a' as unknown as LinkComponent, cornerAction }: ProductCardProps) {
  return (
    <article className="ui-card">
      <div className="ui-card__media">
        {/* A plain img keeps the package framework-free; apps may pass optimized URLs. */}
        {imageUrl ? <img src={imageUrl} alt={imageAlt} loading="lazy" decoding="async" /> : null}
      </div>
      {badge ? <span className="ui-badge">{badge}</span> : null}
      {cornerAction ? <div className="ui-card__corner">{cornerAction}</div> : null}
      <div className="ui-card__body">
        <h3 className="ui-card__title">
          <Link href={href}>{name}</Link>
        </h3>
        <p className="ui-price">
          <span>{price}</span>
          {originalPrice ? <del>{originalPrice}</del> : null}
        </p>
        {outOfStockLabel ? <p className="ui-muted">{outOfStockLabel}</p> : null}
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="ui-card" aria-hidden="true">
      <div className="ui-card__media ui-skeleton" />
      <div className="ui-card__body">
        <Skeleton width="80%" height="1.1rem" />
        <Skeleton width="40%" height="1rem" />
      </div>
    </div>
  );
}

export interface StateProps {
  kind: 'empty' | 'error' | 'success';
  title: string;
  action?: ReactNode;
}

export function StateMessage({ kind, title, action }: StateProps) {
  return (
    <div className="ui-state" data-kind={kind} role={kind === 'error' ? 'alert' : 'status'}>
      <p className="ui-state__title">{title}</p>
      {action}
    </div>
  );
}

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, ButtonLink, Container, ProductCard, ProductCardSkeleton, Skeleton, SkipLink, StateMessage } from './components';
import { isDirection, isTheme } from './tokens';

describe('ui components', () => {
  it('renders buttons and links with variants and extra classes', () => {
    render(
      <>
        <Button variant="primary" className="x">Buy</Button>
        <Button>Plain</Button>
        <ButtonLink href="/a" className="y">Go</ButtonLink>
        <ButtonLink href="/b">Go 2</ButtonLink>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Buy' })).toHaveAttribute('data-variant', 'primary');
    expect(screen.getByRole('button', { name: 'Buy' })).toHaveClass('ui-button', 'x');
    expect(screen.getByRole('button', { name: 'Plain' })).toHaveAttribute('data-variant', 'secondary');
    expect(screen.getByRole('link', { name: 'Go' })).toHaveClass('y');
    expect(screen.getByRole('link', { name: 'Go 2' })).toHaveAttribute('href', '/b');
  });

  it('renders layout helpers', () => {
    const { container } = render(
      <>
        <SkipLink href="#main">Skip</SkipLink>
        <Container>a</Container>
        <Container as="main">b</Container>
        <Skeleton width="10px" height="5px" />
      </>,
    );
    expect(screen.getByRole('link', { name: 'Skip' })).toHaveAttribute('href', '#main');
    expect(container.querySelectorAll('.ui-container')).toHaveLength(2);
    expect(container.querySelector('.ui-skeleton')).toHaveStyle({ width: '10px' });
  });

  it('renders a full product card', () => {
    render(<ProductCard href="/p" name="Food" imageUrl="/i.png" imageAlt="Food image" price="1.000 JOD" originalPrice="2.000 JOD" badge="-50%" outOfStockLabel="Out" />);
    expect(screen.getByRole('link', { name: 'Food' })).toHaveAttribute('href', '/p');
    expect(screen.getByAltText('Food image')).toHaveAttribute('src', '/i.png');
    expect(screen.getByText('2.000 JOD').tagName).toBe('DEL');
    expect(screen.getByText('-50%')).toBeInTheDocument();
    expect(screen.getByText('Out')).toBeInTheDocument();
  });

  it('renders a minimal product card and its skeleton', () => {
    const { container } = render(
      <>
        <ProductCard href="/p" name="Min" imageUrl={null} imageAlt="" price="1" />
        <ProductCardSkeleton />
      </>,
    );
    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(container.querySelector('del')).toBeNull();
    expect(container.querySelector('[aria-hidden="true"].ui-card')).not.toBeNull();
  });

  it('announces states with the right role', () => {
    render(
      <>
        <StateMessage kind="error" title="Broken" action={<Button>Retry</Button>} />
        <StateMessage kind="empty" title="Nothing" />
        <StateMessage kind="success" title="Done" />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Broken');
    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('validates themes and directions', () => {
    expect([isTheme('dark'), isTheme('x'), isDirection('hearth'), isDirection('x'), isDirection(3)]).toEqual([true, false, true, false, false]);
  });
});

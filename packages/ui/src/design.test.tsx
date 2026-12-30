import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button, ButtonLink, Container, ProductCard, StateMessage } from './components';
import { ICON_NAMES, Icon } from './icons';
import { Drawer, Reveal } from './interactive';
import {
  Avatar,
  PageHeader,
  Panel,
  Price,
  QuantityStepper,
  Rating,
  Section,
  SelectField,
  Stat,
  Tag,
  TextAreaField,
  TextField,
  Timeline,
} from './primitives';

describe('buttons and layout', () => {
  it('exposes size, block and loading states', () => {
    render(
      <>
        <Button size="lg" block>
          Big
        </Button>
        <Button loading>Saving</Button>
        <ButtonLink href="/x" variant="accent" size="sm" block>
          Link
        </ButtonLink>
        <Container bleed>wide</Container>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Big' })).toHaveAttribute('data-size', 'lg');
    expect(screen.getByRole('button', { name: 'Big' })).toHaveAttribute('data-block', 'true');
    const saving = screen.getByRole('button', { name: 'Saving' });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute('aria-busy', 'true');
    expect(saving.querySelector('.ui-spinner')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Link' })).toHaveAttribute('data-variant', 'accent');
    expect(screen.getByText('wide')).toHaveAttribute('data-bleed', 'true');
  });
});

describe('product card extras', () => {
  it('shows a badge alone and a state message with text', () => {
    render(
      <>
        <ProductCard href="/p" name="Toy" imageUrl={null} imageAlt="" price="1" badge="New" />
        <StateMessage kind="empty" title="Empty" text="Nothing here yet" />
      </>,
    );
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument();
  });

  it('renders the second photo, quick action, meta and sold-out state', () => {
    const { container } = render(
      <ProductCard
        href="/p"
        name="Bed"
        imageUrl="/a.jpg"
        secondImageUrl="/b.jpg"
        imageAlt="Bed"
        price="10"
        meta="Large"
        outOfStockLabel="Sold out"
        quickAction={<button type="button">Add</button>}
      />,
    );
    expect(container.querySelector('.ui-card__img--second')).toHaveAttribute('src', '/b.jpg');
    expect(container.querySelector('.ui-card')).toHaveAttribute('data-sold-out', 'true');
    expect(screen.getByText('Large')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' }).parentElement).toHaveClass('ui-card__quick');
  });
});

describe('primitives', () => {
  it('renders every icon and flags direction icons for RTL mirroring', () => {
    const { container } = render(
      <>
        {ICON_NAMES.map((name) => (
          <Icon key={name} name={name} />
        ))}
        <Icon name="check" title="Done" size={32} />
      </>,
    );
    expect(container.querySelectorAll('svg')).toHaveLength(ICON_NAMES.length + 1);
    expect(container.querySelectorAll('svg[data-flip="true"]')).toHaveLength(2);
    expect(screen.getByRole('img', { name: 'Done' })).toHaveAttribute('width', '32');
  });

  it('renders tags, panels, price, rating, section, header, stat, avatar and timeline', () => {
    render(
      <>
        <Tag tone="success" dot>
          Paid
        </Tag>
        <Tag>Plain</Tag>
        <Panel flat as="section">
          flat
        </Panel>
        <Panel>solid</Panel>
        <Price value="5" original="8" size="lg" />
        <Rating value={4.5} label="4.5 out of 5" count={12} />
        <Rating value={3} label="3 out of 5" />
        <Section eyebrow="New" title="Fresh" action={<a href="/all">All</a>}>
          body
        </Section>
        <Section title="Bare">body</Section>
        <PageHeader title="Orders" description="All orders" actions={<button type="button">Export</button>} />
        <PageHeader title="Solo" />
        <Stat label="Sales" value="1,000" delta="+4%" trend="up" />
        <Stat label="Orders" value="9" />
        <Avatar name="Sara Al Omari Extra" />
        <Timeline
          items={[
            { id: '1', title: 'Created', time: 'now', text: 'by admin' },
            { id: '2', title: 'Sent' },
          ]}
        />
      </>,
    );
    expect(screen.getByText('Paid')).toHaveAttribute('data-dot', 'true');
    expect(screen.getByText('8').tagName).toBe('DEL');
    expect(screen.getByRole('img', { name: '4.5 out of 5' })).toHaveTextContent('4.5(12)');
    expect(screen.getByRole('img', { name: '3 out of 5' })).toHaveTextContent('3.0');
    expect(screen.getByRole('heading', { name: 'Fresh' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Solo' })).toBeInTheDocument();
    expect(screen.getByText('+4%')).toHaveAttribute('data-tone', 'up');
    expect(screen.getByText('SA')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('by admin')).toBeInTheDocument();
  });

  it('wires labels, hints and errors on fields', () => {
    render(
      <>
        <TextField label="Name" hint="Full name" error="Required" />
        <TextField label="Email" />
        <TextAreaField label="Note" />
        <TextAreaField label="Bio" error="Too long" />
        <SelectField label="Size" error="Pick" />
        <SelectField label="City" hint="Pick one">
          <option>Amman</option>
        </SelectField>
      </>,
    );
    expect(screen.getByLabelText('Bio')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Size')).toHaveAttribute('aria-invalid', 'true');
    const name = screen.getByLabelText('Name');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name.getAttribute('aria-describedby')).toContain('-hint');
    expect(name.getAttribute('aria-describedby')).toContain('-error');
    expect(screen.getByText('Required')).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText('Note')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Note')).not.toHaveAttribute('aria-describedby');
    expect(screen.getByLabelText('City')).toHaveAttribute('aria-describedby');
  });

  it('steps a quantity within its limits', () => {
    const onChange = vi.fn();
    const { rerender } = render(<QuantityStepper value={2} max={3} onChange={onChange} decreaseLabel="Less" increaseLabel="More" />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Less' }));
    expect(onChange.mock.calls).toEqual([[3], [1]]);
    rerender(<QuantityStepper value={3} max={3} onChange={onChange} decreaseLabel="Less" increaseLabel="More" />);
    expect(screen.getByRole('button', { name: 'More' })).toBeDisabled();
    rerender(<QuantityStepper value={1} onChange={onChange} decreaseLabel="Less" increaseLabel="More" />);
    expect(screen.getByRole('button', { name: 'Less' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More' })).toBeEnabled();
  });
});

describe('Drawer', () => {
  it('closes on Escape and scrim, locks scroll and restores focus', () => {
    const onClose = vi.fn();
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { container, rerender } = render(
      <Drawer open onClose={onClose} title="Cart" closeLabel="Close" side="bottom">
        <p>items</p>
      </Drawer>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Cart' });
    expect(dialog).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(container.querySelector('.ui-drawer__scrim') as Element);
    expect(onClose).toHaveBeenCalledTimes(3);
    rerender(
      <Drawer open={false} onClose={onClose} title="Cart" closeLabel="Close">
        <p>items</p>
      </Drawer>,
    );
    expect(document.body.style.overflow).toBe('');
    expect(opener).toHaveFocus();
    expect(container.querySelector('.ui-drawer')).toHaveAttribute('data-open', 'false');
    opener.remove();
  });

  it('does nothing while closed', () => {
    render(
      <Drawer open={false} onClose={() => undefined} title="Cart" closeLabel="Close">
        x
      </Drawer>,
    );
    expect(document.body.style.overflow).toBe('');
  });
});

describe('Reveal', () => {
  let callback: IntersectionObserverCallback = () => undefined;
  const disconnect = vi.fn();
  let reduced = false;
  let top = 2000;

  beforeEach(() => {
    reduced = false;
    top = 2000;
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          callback = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top }) as DOMRect);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    disconnect.mockClear();
  });

  it('hides below-the-fold content, then shows it once when it enters the viewport', () => {
    const { container } = render(<Reveal delay={80}>hi</Reveal>);
    const node = container.querySelector('.ui-reveal') as HTMLElement;
    expect(node).toHaveAttribute('data-state', 'hidden');
    expect(node.style.getPropertyValue('--reveal-delay')).toBe('80ms');
    act(() => callback([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(node).toHaveAttribute('data-state', 'hidden');
    act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(node).toHaveAttribute('data-state', 'shown');
    expect(disconnect).toHaveBeenCalled();
  });

  it('leaves visible content and reduced-motion users alone', () => {
    top = 10;
    const first = render(<Reveal>above</Reveal>);
    expect(first.container.querySelector('.ui-reveal')).toHaveAttribute('data-state', 'visible');
    first.unmount();
    top = 2000;
    reduced = true;
    const second = render(<Reveal>reduced</Reveal>);
    expect(second.container.querySelector('.ui-reveal')).toHaveAttribute('data-state', 'visible');
  });
});

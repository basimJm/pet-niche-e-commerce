import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@niche/core';
import { router } from '../../testing/navigation';
import { failWith, renderApp } from '../../testing/render';
import { flush, user } from '../../testing/user';
import { AddressForm } from '../forms/AddressForm';
import { FormError, SelectField, TextAreaField, TextField } from '../forms/fields';
import { LoginFlow } from './LoginFlow';

afterEach(() => vi.useRealTimers());

const phoneStep = async (phone: string, options: Parameters<typeof renderApp>[1] = {}) => {
  renderApp(<LoginFlow locale="en" next="/en/cart" />, options);
  await flush();
  await user.type(screen.getByLabelText('Mobile number'), phone);
  await user.submit(screen.getByRole('button', { name: 'Send code' }).closest('form') as HTMLFormElement);
  await flush();
};

const fillAddress = async () => {
  await user.type(screen.getByLabelText('City'), 'mock-city-1');
  await flush();
  await user.type(screen.getByLabelText('Area'), 'mock-area-1');
  await user.type(screen.getByLabelText('Street'), 'Main St');
};

describe('LoginFlow', () => {
  it('validates the phone and shows server refusals', async () => {
    renderApp(<LoginFlow locale="en" next="/en" />);
    await flush();
    await user.submit(screen.getByRole('button', { name: 'Send code' }).closest('form') as HTMLFormElement);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid mobile number');
    await user.type(screen.getByLabelText('Mobile number'), '0790000000');
    await user.submit(screen.getByRole('button', { name: 'Send code' }).closest('form') as HTMLFormElement);
    await flush();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByLabelText('Verification code')).toBeNull();
  });

  it('signs in an existing customer with the code and returns to the page they wanted', async () => {
    await phoneStep('0791234567');
    const code = screen.getByLabelText('Verification code');
    await user.type(code, '12ab');
    expect(code).toHaveValue('12');
    await user.submit(code.closest('form') as HTMLFormElement);
    expect(screen.getByRole('alert')).toHaveTextContent('6-digit');
    await user.type(code, '000000');
    await user.submit(code.closest('form') as HTMLFormElement);
    await flush();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.type(code, '123456');
    await user.submit(code.closest('form') as HTMLFormElement);
    await flush();
    expect(router.replace).toHaveBeenCalledWith('/en/cart');
    expect(document.querySelector('.toast')).not.toBeNull();
  });

  it('counts down before the code can be sent again and can go back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await phoneStep('0791234567', { overrides: { auth: { requestOtp: async () => ({ resendAfterSeconds: 0, expiresInSeconds: 300 }) } } });
    const resend = screen.getByRole('button', { name: /Resend in 60s/ });
    expect(resend).toBeDisabled();
    for (let i = 0; i < 61; i += 1) await act(async () => void vi.advanceTimersByTime(1000));
    await user.click(screen.getByRole('button', { name: 'Resend code' }));
    await flush();
    expect(screen.getByRole('button', { name: /Resend in/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Use another number' }));
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
  });

  it('registers a new customer with a first address', async () => {
    await phoneStep('0771111111');
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.submit(screen.getByLabelText('Verification code').closest('form') as HTMLFormElement);
    await flush();
    expect(screen.getByRole('heading', { name: 'Almost done' })).toBeInTheDocument();
    const finish = screen.getByRole('button', { name: 'Create account' });
    await user.submit(finish.closest('form') as HTMLFormElement);
    await flush();
    await user.type(screen.getByLabelText('First name'), 'Sam');
    await user.type(screen.getByLabelText('Last name'), 'Lee');
    await user.submit(finish.closest('form') as HTMLFormElement);
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    await fillAddress();
    await user.submit(finish.closest('form') as HTMLFormElement);
    await flush();
    expect(router.replace).toHaveBeenCalledWith('/en/cart');
  });

  it('asks for the name before registering', async () => {
    await phoneStep('0771111111');
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.submit(screen.getByLabelText('Verification code').closest('form') as HTMLFormElement);
    await flush();
    await fillAddress();
    await user.submit(screen.getByRole('button', { name: 'Create account' }).closest('form') as HTMLFormElement);
    await flush();
    expect(screen.getAllByRole('alert').some((a) => a.textContent === 'Enter your name')).toBe(true);
  });

  it('skips the form when already signed in', async () => {
    renderApp(<LoginFlow locale="en" next="/en/account" />, { signedIn: true });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/en/account'));
  });
});

describe('AddressForm', () => {
  it('validates required fields, then submits trimmed values in full mode and marks itself dirty', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const onCancel = vi.fn();
    renderApp(<AddressForm locale="en" mode="full" submitLabel="Save" onSubmit={onSubmit} onCancel={onCancel} initial={{ label: 'Home', building: null }} />);
    await flush();
    const form = screen.getByRole('button', { name: 'Save' }).closest('form') as HTMLFormElement;
    await user.submit(form);
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Area')).toBeDisabled();
    await user.type(screen.getByLabelText('City'), 'mock-city-1');
    await flush();
    await user.type(screen.getByLabelText('City'), 'mock-city-2');
    await flush();
    await user.type(screen.getByLabelText('City'), 'mock-city-1');
    await flush();
    await user.type(screen.getByLabelText('Area'), 'mock-area-2');
    await user.type(screen.getByLabelText('Street'), '  Main  ');
    await user.type(screen.getByLabelText('Building'), '5');
    await user.type(screen.getByLabelText('Apartment'), '6');
    await user.type(screen.getByLabelText('Label'), '  Work ');
    await user.type(screen.getByLabelText(/Recipient/), 'Al');
    await user.type(screen.getByLabelText(/Notes/), 'Ring');
    expect(form).toHaveAttribute('data-dirty', 'true');
    await user.submit(form);
    expect(onSubmit).toHaveBeenCalledWith({ cityId: 'mock-city-1', areaId: 'mock-area-2', street: 'Main', building: '5', apartment: '6', label: 'Work', recipientName: 'Al', phone: undefined, deliveryNotes: 'Ring' });
    expect(form).not.toHaveAttribute('data-dirty');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('shows field errors from the server and other failures', async () => {
    const onSubmit = vi.fn()
      .mockRejectedValueOnce(new ApiError('VALIDATION_FAILED', 'x', 422, [{ field: 'street', message: 'Too short' }], undefined))
      .mockRejectedValueOnce(new Error('boom'));
    renderApp(<AddressForm locale="en" mode="registration" submitLabel="Go" onSubmit={onSubmit} initial={{ cityId: 'mock-city-1', areaId: 'mock-area-1', street: 'S' }} />);
    await flush();
    const form = screen.getByRole('button', { name: 'Go' }).closest('form') as HTMLFormElement;
    await user.submit(form);
    expect(screen.getByText('Too short')).toBeInTheDocument();
    await user.submit(form);
    expect(screen.queryByText('Too short')).toBeNull();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByLabelText('Label')).toBeNull();
  });

  it('reports locations that fail to load', async () => {
    const view = renderApp(<AddressForm locale="en" mode="registration" submitLabel="Go" onSubmit={async () => undefined} />, { overrides: { addresses: { cities: failWith('INTERNAL_ERROR', 500) } } });
    await flush();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    view.unmount();
    renderApp(<AddressForm locale="en" mode="registration" submitLabel="Go" onSubmit={async () => undefined} initial={{ cityId: 'mock-city-1' }} />, { overrides: { addresses: { areas: failWith('INTERNAL_ERROR', 500) } } });
    await flush();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

describe('fields', () => {
  it('links hints and errors to inputs', () => {
    render(
      <>
        <TextField label="A" hint="hint" />
        <TextField label="B" error="bad" hint="hint" />
        <TextAreaField label="C" error="bad" />
        <TextAreaField label="D" />
        <SelectField label="E" hint="h"><option>x</option></SelectField>
        <SelectField label="F" error="e"><option>x</option></SelectField>
        <FormError message={null} />
        <FormError message="oops" />
      </>,
    );
    expect(screen.getByLabelText('A')).toHaveAttribute('aria-describedby', expect.stringContaining('hint'));
    expect(screen.getByLabelText('B')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('B')).toHaveAttribute('aria-describedby', expect.stringContaining('error'));
    expect(screen.getByLabelText('D')).not.toHaveAttribute('aria-describedby');
    expect(screen.getByLabelText('E')).toHaveAttribute('aria-describedby', expect.stringContaining('hint'));
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual(['bad', 'bad', 'e', 'oops']);
    fireEvent.change(screen.getByLabelText('A'), { target: { value: 'z' } });
  });
});

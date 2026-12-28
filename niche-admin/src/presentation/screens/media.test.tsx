import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@niche/core';
import { adminGateway } from '../../infrastructure/api';
import { renderApp } from '../../testing/render';
import { MediaScreen } from './MediaScreen';

const file = (size = 10) => {
  const image = new File(['x'], 'pic.png', { type: 'image/png' });
  Object.defineProperty(image, 'size', { value: size });
  return image;
};
const choose = (image: File) => fireEvent.change(screen.getByLabelText('Choose an image file'), { target: { files: [image] } });

describe('MediaScreen', () => {
  it('lists media, filters unused items and shows the empty state', async () => {
    await renderApp(<MediaScreen />);
    expect(await screen.findByRole('cell', { name: 'media-spare-1' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Usage'), { target: { value: 'false' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    const view = await renderApp(<MediaScreen />, { scenario: 'empty' });
    expect(await screen.findAllByText('Nothing here yet')).not.toHaveLength(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Upload image' }).at(-1) as HTMLElement);
    view.unmount();
  });

  it('uploads a new image and replaces the file of an existing one', async () => {
    const upload = vi.fn(async () => ({})) as unknown as typeof adminGateway.upload;
    await renderApp(<MediaScreen />, { gateway: { ...adminGateway, upload } });
    await screen.findByRole('cell', { name: 'media-spare-1' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Upload image' })[0] as HTMLElement);
    choose(file());
    expect(await screen.findByText('Image uploaded')).toBeInTheDocument();
    expect(upload).toHaveBeenLastCalledWith('POST', '/media', expect.any(File));
    fireEvent.click(screen.getByRole('button', { name: 'Replace file media-spare-1' }));
    choose(file());
    expect(await screen.findByText('File replaced')).toBeInTheDocument();
    expect(upload).toHaveBeenLastCalledWith('PUT', '/media/media-spare-1/file', expect.any(File));
    fireEvent.change(screen.getByLabelText('Choose an image file'), { target: { files: [] } });
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('refuses files over the size limit and reports upload failures', async () => {
    const failing = { ...adminGateway, upload: async () => Promise.reject(new ApiError('UNSUPPORTED_MEDIA_TYPE', 'Only images.', 415)) } as unknown as typeof adminGateway;
    await renderApp(<MediaScreen />, { gateway: failing });
    await screen.findByRole('cell', { name: 'media-spare-1' });
    choose(file(6 * 1024 * 1024));
    expect(await screen.findByText('The file is larger than 5 MB.')).toBeInTheDocument();
    choose(file());
    expect(await screen.findByText('Only images.')).toBeInTheDocument();
  });

  it('deletes an unused item and explains why one in use cannot go', async () => {
    await renderApp(<MediaScreen />);
    await screen.findByRole('cell', { name: 'media-spare-1' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete media-spare-1' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Deleted')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('cell', { name: 'media-spare-1' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Delete media-1' }));
    expect(within(screen.getByRole('dialog')).getByText(/still attached/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument();
  });
});

describe('MediaScreen videos', () => {
  it('shows videos without a replace action or dimensions', async () => {
    const withVideo = {
      ...adminGateway,
      list: async () => ({ items: [{ id: 'video-1', kind: 'video', url: 'https://cdn.example.test/v.mp4', attached: true, createdAt: '2026-01-01T00:00:00.000Z' }], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
    } as unknown as typeof adminGateway;
    await renderApp(<MediaScreen />, { gateway: withVideo });
    expect(await screen.findByRole('cell', { name: 'video-1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Replace file/ })).toBeNull();
  });
});

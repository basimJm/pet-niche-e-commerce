import { isUnavailable } from './errors';

export type Loaded<T> = { status: 'ok'; data: T } | { status: 'error'; maintenance: boolean };

/** Turns a failed server side load into data a page can render, so one failure never crashes the page. */
export async function loaded<T>(promise: Promise<T>): Promise<Loaded<T>> {
  try {
    return { status: 'ok', data: await promise };
  } catch (error) {
    return { status: 'error', maintenance: isUnavailable(error) };
  }
}

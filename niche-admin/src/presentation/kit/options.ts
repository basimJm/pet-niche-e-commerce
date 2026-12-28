'use client';
import { useGateway, useLocale } from '../context';
import type { Option } from '../../domain/form';
import { ui } from '../../infrastructure/config';
import { useAsync } from './useAsync';

/** Choices for a select from a list endpoint (suppliers, categories, media). Empty until loaded. */
export function useOptions<T>(path: string, toOption: (row: T, text: ReturnType<typeof useLocale>['text']) => Option, query: Record<string, string> = {}): Option[] {
  const gateway = useGateway();
  const { text } = useLocale();
  const state = useAsync(() => gateway.list<T>(path, { ...query, limit: ui.optionsLimit }), [path, JSON.stringify(query)]);
  return (state.data?.items ?? []).map((row) => toOption(row, text));
}

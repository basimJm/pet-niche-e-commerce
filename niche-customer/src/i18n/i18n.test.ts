import { messageKeys } from '@niche/core';
import { describe, expect, it } from 'vitest';
import { messages } from './index';

describe('i18n', () => {
  it('has the same keys in Arabic and English', () => {
    expect(messageKeys(messages.ar).sort()).toEqual(messageKeys(messages.en).sort());
  });
});

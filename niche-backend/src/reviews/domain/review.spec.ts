import { authorLabel, summarize } from './review.js';

describe('review rules', () => {
  it('averages visible ratings to two decimals and counts the distribution', () => {
    expect(summarize({ 5: 2, 4: 1 })).toEqual({ average: 4.67, count: 3, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 } });
  });

  it('is zero without reviews', () => {
    expect(summarize({})).toMatchObject({ average: 0, count: 0 });
  });

  it('shows only the first name and the initial of the last name', () => {
    expect(authorLabel(' Layla ', 'Haddad')).toBe('Layla H.');
    expect(authorLabel('Layla', ' ')).toBe('Layla');
  });
});

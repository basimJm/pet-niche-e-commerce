import { isSafeMarkdown } from './page.js';

describe('isSafeMarkdown', () => {
  it.each(['# Title\n\n**bold** [link](https://example.com) and <https://example.com/a>', 'Price < 5 and 3 > 2', 'نص عربي [رابط](/about)'])('accepts %s', (text) => {
    expect(isSafeMarkdown(text)).toBe(true);
  });

  it.each(['<script>alert(1)</script>', 'x <img src=x onerror=alert(1)>', '<!-- c -->', '[a](javascript:alert(1))', '[a]( JavaScript:alert(1))', '[a](data:text/html;base64,AAAA)', '<a href="x">y</a>', '[a](vbscript:x)'])('rejects %s', (text) => {
    expect(isSafeMarkdown(text)).toBe(false);
  });
});

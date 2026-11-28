import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from './safe-redirect';

describe('safeRedirectPath', () => {
  it('keeps relative paths', () => {
    expect(safeRedirectPath('/portfolio/abc')).toBe('/portfolio/abc');
  });

  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])(
    'falls back for %s',
    (value) => {
      expect(safeRedirectPath(value)).toBe('/portfolio');
    },
  );
});

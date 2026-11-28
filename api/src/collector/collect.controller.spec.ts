import { hasCollectSecret } from './collect.controller.js';

describe('hasCollectSecret', () => {
  const secret = 'k'.repeat(48);
  it('accepts only the exact bearer secret', () => {
    expect(hasCollectSecret(`Bearer ${secret}`, secret)).toBe(true);
    expect(hasCollectSecret(`Bearer ${secret}x`, secret)).toBe(false);
    expect(hasCollectSecret(`Bearer ${secret.slice(1)}`, secret)).toBe(false);
    expect(hasCollectSecret(secret, secret)).toBe(false); // missing "Bearer "
    expect(hasCollectSecret('Bearer ', secret)).toBe(false);
    expect(hasCollectSecret(undefined, secret)).toBe(false);
  });
});

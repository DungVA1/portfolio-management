import { redisOptionsFromUrl } from './redis-url.js';

describe('redisOptionsFromUrl', () => {
  it('parses password, port and db', () => {
    expect(redisOptionsFromUrl('redis://:p%40ss@cache:6380/15')).toMatchObject({
      host: 'cache',
      port: 6380,
      password: 'p@ss',
      db: 15,
      tls: undefined,
    });
  });
  it('enables TLS for rediss://', () => {
    expect(redisOptionsFromUrl('rediss://user:pw@host').tls).toEqual({});
  });
});

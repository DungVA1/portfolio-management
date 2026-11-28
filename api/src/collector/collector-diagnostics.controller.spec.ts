import type { Request } from 'express';
import type { Env } from '../config/env.js';
import { CollectorDiagnosticsController } from './collector-diagnostics.controller.js';
import { diagnoseBtmc } from './collector-diagnostics.js';

vi.mock('./collector-diagnostics.js', () => ({ diagnoseBtmc: vi.fn().mockResolvedValue({ dns: {}, tls: [], http: [] }) }));

describe('diagnostic endpoint authorization', () => {
  const secret = 'diagnostic-test-'.repeat(4);
  beforeEach(() => vi.clearAllMocks());

  it('does not initiate network probes without the exact collection secret', () => {
    const controller = new CollectorDiagnosticsController({ COLLECT_SECRET: secret } as Env);
    for (const authorization of [undefined, 'Bearer wrong', secret]) {
      expect(() => controller.diagnose({ headers: { authorization } } as Request)).toThrow('Invalid collect secret');
    }
    expect(diagnoseBtmc).not.toHaveBeenCalled();
  });

  it('requires a configured secret and permits an authenticated probe', async () => {
    const req = { headers: { authorization: `Bearer ${secret}` } } as Request;
    expect(() => new CollectorDiagnosticsController({} as Env).diagnose(req)).toThrow('Invalid collect secret');
    await expect(new CollectorDiagnosticsController({ COLLECT_SECRET: secret } as Env).diagnose(req)).resolves.toEqual({ dns: {}, tls: [], http: [] });
    expect(diagnoseBtmc).toHaveBeenCalledOnce();
  });
});

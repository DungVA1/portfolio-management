import { DynamicModule, Global, Module } from '@nestjs/common';
import type { Env } from './env.js';

/** Injection token for the typed, validated environment (PLAN.md section 4.1, rule 3). */
export const ENV = Symbol('ENV');

@Global()
@Module({})
export class EnvModule {
  static forRoot(env: Env): DynamicModule {
    return { module: EnvModule, providers: [{ provide: ENV, useValue: env }], exports: [ENV] };
  }
}

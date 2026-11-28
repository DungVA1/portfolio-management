import { Module } from '@nestjs/common';
import { CollectController } from './collect.controller.js';
import { CollectorCoreModule } from './collector-core.module.js';

/** COLLECTOR_MODE=http: no scheduler in the process; POST /internal/collect runs one collection. */
@Module({ imports: [CollectorCoreModule], controllers: [CollectController] })
export class CollectorHttpModule {}

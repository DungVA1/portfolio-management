import { Module } from '@nestjs/common';
import { CollectController } from './collect.controller.js';
import { CollectorCoreModule } from './collector-core.module.js';
import { CollectorDiagnosticsController } from './collector-diagnostics.controller.js';

/** COLLECTOR_MODE=http: no scheduler in the process; POST /internal/collect runs one collection. */
@Module({ imports: [CollectorCoreModule], controllers: [CollectController, CollectorDiagnosticsController] })
export class CollectorHttpModule {}

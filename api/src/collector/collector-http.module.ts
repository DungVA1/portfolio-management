import { Module } from '@nestjs/common';
import { CollectController } from './collect.controller.js';
import { CollectorCoreModule } from './collector-core.module.js';
import { CollectorDiagnosticsController } from './collector-diagnostics.controller.js';
import { PricesModule } from '../prices/prices.module.js';
import { PriceImportController } from './price-import.controller.js';
import { PriceImportService } from './price-import.service.js';

/** COLLECTOR_MODE=http: no scheduler in the process; POST /internal/collect runs one collection. */
@Module({
  imports: [CollectorCoreModule, PricesModule],
  controllers: [CollectController, CollectorDiagnosticsController, PriceImportController],
  providers: [PriceImportService],
})
export class CollectorHttpModule {}

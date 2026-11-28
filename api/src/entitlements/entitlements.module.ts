import { Global, Module } from '@nestjs/common';
import { ENTITLEMENT_SOURCE, NoBillingEntitlementSource } from './entitlement-source.js';
import { EntitlementsController } from './entitlements.controller.js';
import { EntitlementsService } from './entitlements.service.js';
import { FeatureGuard } from './require-feature.js';

@Global()
@Module({
  controllers: [EntitlementsController],
  providers: [EntitlementsService, FeatureGuard, { provide: ENTITLEMENT_SOURCE, useClass: NoBillingEntitlementSource }],
  exports: [EntitlementsService, FeatureGuard],
})
export class EntitlementsModule {}

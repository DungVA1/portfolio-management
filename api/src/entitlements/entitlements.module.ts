import { Global, Module } from '@nestjs/common';
import { ENTITLEMENT_SOURCE, DatabaseEntitlementSource } from './entitlement-source.js';
import { EntitlementsController } from './entitlements.controller.js';
import { EntitlementsService } from './entitlements.service.js';
import { FeatureGuard } from './require-feature.js';
import { PlansController } from './plans.controller.js';

@Global()
@Module({
  controllers: [EntitlementsController, PlansController],
  providers: [EntitlementsService, FeatureGuard, { provide: ENTITLEMENT_SOURCE, useClass: DatabaseEntitlementSource }],
  exports: [EntitlementsService, FeatureGuard],
})
export class EntitlementsModule {}

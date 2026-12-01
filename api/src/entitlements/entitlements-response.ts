import { Feature } from '../common/features.js';
import type { Entitlements } from './entitlements.service.js';

/** Only capabilities currently used for UI choices and limit messaging cross the HTTP boundary. */
export function entitlementsDto(entitlements: Entitlements) {
  const grant = (feature: keyof Entitlements['features']) => ({
    enabled: entitlements.features[feature].enabled,
    limit: entitlements.features[feature].limit,
  });
  return {
    billingEnabled: entitlements.billingEnabled,
    features: {
      [Feature.PortfolioCrypto]: grant(Feature.PortfolioCrypto),
      [Feature.PortfolioBanking]: grant(Feature.PortfolioBanking),
      [Feature.PortfolioMaxCount]: grant(Feature.PortfolioMaxCount),
      [Feature.PortfolioMaxTransactions]: grant(Feature.PortfolioMaxTransactions),
    },
  };
}

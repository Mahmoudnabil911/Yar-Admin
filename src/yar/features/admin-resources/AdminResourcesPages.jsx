import React from 'react';
import ResourceAdminPage from './ResourceAdminPage';
import { RESOURCE_CONFIGS } from './resourceConfigs';

export { default as AppVersionsPage } from './AppVersionsPage';

export function AirportsPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS.airports} />;
}

export function PaymentInstructionsPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS['payment-instructions']} />;
}

export function PromotionsPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS.promotions} />;
}

export function CouponsPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS.coupons} />;
}

export function RoomSeasonsPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS['room-seasons']} />;
}

export function LegacyContentPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS.content} />;
}

export function RoomAvailabilityPage() {
  return <ResourceAdminPage config={RESOURCE_CONFIGS['room-availability']} />;
}

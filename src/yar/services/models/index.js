// Register the pure data models (schemas, validation and calculations over
// server-provided records) in dependency order. No records are created here:
// business data comes from the backend only.
import './catalog-hotels.js';
import './catalog-packages.js';
import './catalog-services.js';
import './catalog-tours.js';
import './operations-model.js';
import './supplier-credit-model.js';
import './pricing-engine.js';
import './staff-model.js';
import './audience-data.js';
import './behavior-data.js';
import './content-model.js';

export const catalogTypes = globalThis.YAR_CATALOG_TYPES;
export const operationsModel = globalThis.YAROperationsModel;
export const supplierCreditModel = globalThis.YARSupplierCreditModel;
export const pricingEngine = globalThis.YARPricingEngine;
export const staffModel = globalThis.YARStaffModel;
export const audienceData = globalThis.YARAudienceData;
export const behaviorData = globalThis.YARBehaviorData;
export const contentModel = globalThis.YARContentModel;

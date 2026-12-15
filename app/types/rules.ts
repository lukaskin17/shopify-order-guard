export interface ProductRule {
  id: string;
  productId: string;
  productTitle: string;
  minQty: number | null;
  maxQty: number | null;
  multipleOf: number | null;
}

export interface ValidationMessages {
  minSubtotal: string;
  maxSubtotal: string;
  minCartQty: string;
  maxCartQty: string;
  productMinQty: string;
  productMaxQty: string;
  productMultiple: string;
  poBoxBlocked: string;
  zipBlocked: string;
}

export interface ValidationConfig {
  enabled: boolean;
  minOrderSubtotal: number | null;
  maxOrderSubtotal: number | null;
  minCartQuantity: number | null;
  maxCartQuantity: number | null;
  blockPoBox: boolean;
  blockedZipPrefixes: string[];
  productRules: ProductRule[];
  messages: ValidationMessages;
}

export interface ShippingRuleConditions {
  minSubtotal: number | null;
  maxSubtotal: number | null;
  minTotalQuantity: number | null;
  maxTotalQuantity: number | null;
  countryCodes: string[];
  zipPrefixes: string[];
  onlyWhenPoBox: boolean;
}

export interface ShippingRule {
  id: string;
  name: string;
  enabled: boolean;
  action: "hide" | "rename";
  matchMethodContains: string;
  renameTo: string;
  conditions: ShippingRuleConditions;
}

export interface DeliveryConfig {
  enabled: boolean;
  rules: ShippingRule[];
}

export const DEFAULT_VALIDATION_MESSAGES: ValidationMessages = {
  minSubtotal:
    "Minimum order subtotal is {min}. Your current subtotal is {current}.",
  maxSubtotal:
    "Maximum order subtotal is {max}. Please reduce your cart to continue.",
  minCartQty:
    "Please add at least {min} items to your cart before checking out (currently {current}).",
  maxCartQty:
    "Maximum {max} total items allowed per order (currently {current}).",
  productMinQty:
    "{product} requires a minimum quantity of {min} (currently {current}).",
  productMaxQty:
    "{product} is limited to a maximum of {max} per order (currently {current}).",
  productMultiple:
    "{product} must be ordered in multiples of {multiple} (currently {current}).",
  poBoxBlocked:
    "We cannot ship to P.O. Box, APO, or FPO addresses. Please enter a street address.",
  zipBlocked:
    "Shipping is currently unavailable for postal/ZIP code {zip}.",
};

export const DEFAULT_VALIDATION_CONFIG: ValidationConfig = {
  enabled: true,
  minOrderSubtotal: null,
  maxOrderSubtotal: null,
  minCartQuantity: null,
  maxCartQuantity: null,
  blockPoBox: false,
  blockedZipPrefixes: [],
  productRules: [],
  messages: { ...DEFAULT_VALIDATION_MESSAGES },
};

export const DEFAULT_DELIVERY_CONFIG: DeliveryConfig = {
  enabled: true,
  rules: [],
};

export const METAFIELD_NAMESPACE = "$app:order-guard";
export const METAFIELD_KEY = "config";
export const VALIDATION_FUNCTION_HANDLE = "order-guard-validation";
export const DELIVERY_FUNCTION_HANDLE = "order-guard-delivery";
export const VALIDATION_TITLE = "OrderGuard: Cart & Checkout Rules";
export const DELIVERY_TITLE = "OrderGuard: Shipping & Delivery Rules";

export function countActiveValidationRules(config: ValidationConfig): number {
  let count = 0;
  if (config.minOrderSubtotal !== null && config.minOrderSubtotal > 0) count++;
  if (config.maxOrderSubtotal !== null && config.maxOrderSubtotal > 0) count++;
  if (config.minCartQuantity !== null && config.minCartQuantity > 0) count++;
  if (config.maxCartQuantity !== null && config.maxCartQuantity > 0) count++;
  if (config.blockPoBox) count++;
  if (config.blockedZipPrefixes.length > 0) count++;
  count += config.productRules.length;
  return count;
}

export function countActiveDeliveryRules(config: DeliveryConfig): number {
  return config.rules.filter((r) => r.enabled).length;
}

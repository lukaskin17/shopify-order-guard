export type DeliveryTransformOperation =
  | {
      deliveryOptionHide: {
        deliveryOptionHandle: string;
      };
    }
  | {
      deliveryOptionRename: {
        deliveryOptionHandle: string;
        title: string;
      };
    };

export interface CartDeliveryOptionsTransformRunResult {
  operations: DeliveryTransformOperation[];
}

export interface DeliveryCustomizationInput {
  cart: {
    cost: {
      subtotalAmount: {
        amount: string;
      };
    };
    lines: Array<{
      quantity: number;
    }>;
    deliveryGroups: Array<{
      deliveryAddress?: {
        address1?: string | null;
        address2?: string | null;
        zip?: string | null;
        countryCode?: string | null;
        provinceCode?: string | null;
      } | null;
      deliveryOptions: Array<{
        handle: string;
        title?: string | null;
        cost?: {
          amount: string;
        };
      }>;
    }>;
  };
  deliveryCustomization?: {
    metafield?: {
      jsonValue?: unknown;
    } | null;
  } | null;
}

interface ShippingRuleConditions {
  minSubtotal?: number | null;
  maxSubtotal?: number | null;
  minTotalQuantity?: number | null;
  maxTotalQuantity?: number | null;
  countryCodes?: string[];
  zipPrefixes?: string[];
  onlyWhenPoBox?: boolean;
}

interface ShippingRule {
  id?: string;
  name?: string;
  enabled?: boolean;
  action: "hide" | "rename";
  matchMethodContains: string;
  renameTo?: string;
  conditions?: ShippingRuleConditions;
}

interface DeliveryConfig {
  enabled?: boolean;
  rules?: ShippingRule[];
}

const PO_BOX_REGEX =
  /\b(p\.?\s*o\.?\s*box|post\s+office\s+box|pob\s+\d+|a\.?p\.?o\.?|f\.?p\.?o\.?|d\.?p\.?o\.?)\b/i;

function isPoBox(address1?: string | null, address2?: string | null): boolean {
  const combined = `${address1 ?? ""} ${address2 ?? ""}`.trim();
  if (!combined) return false;
  return PO_BOX_REGEX.test(combined);
}

function matchesConditions(
  conditions: ShippingRuleConditions | undefined,
  subtotal: number,
  totalQty: number,
  address?: {
    address1?: string | null;
    address2?: string | null;
    zip?: string | null;
    countryCode?: string | null;
  } | null,
): boolean {
  if (!conditions) return true;

  if (
    typeof conditions.minSubtotal === "number" &&
    conditions.minSubtotal > 0 &&
    (Number.isNaN(subtotal) || subtotal < conditions.minSubtotal)
  ) {
    return false;
  }

  if (
    typeof conditions.maxSubtotal === "number" &&
    conditions.maxSubtotal > 0 &&
    (Number.isNaN(subtotal) || subtotal > conditions.maxSubtotal)
  ) {
    return false;
  }

  if (
    typeof conditions.minTotalQuantity === "number" &&
    conditions.minTotalQuantity > 0 &&
    totalQty < conditions.minTotalQuantity
  ) {
    return false;
  }

  if (
    typeof conditions.maxTotalQuantity === "number" &&
    conditions.maxTotalQuantity > 0 &&
    totalQty > conditions.maxTotalQuantity
  ) {
    return false;
  }

  const countries = Array.isArray(conditions.countryCodes)
    ? conditions.countryCodes.map((c) => c.trim().toUpperCase()).filter(Boolean)
    : [];
  if (countries.length > 0) {
    const addrCountry = address?.countryCode?.trim().toUpperCase() ?? "";
    if (!addrCountry || !countries.includes(addrCountry)) {
      return false;
    }
  }

  const zipPrefixes = Array.isArray(conditions.zipPrefixes)
    ? conditions.zipPrefixes.map((z) => z.trim().toUpperCase()).filter(Boolean)
    : [];
  if (zipPrefixes.length > 0) {
    const addrZip = address?.zip?.trim().toUpperCase() ?? "";
    if (!addrZip || !zipPrefixes.some((p) => addrZip.startsWith(p))) {
      return false;
    }
  }

  if (conditions.onlyWhenPoBox) {
    if (!isPoBox(address?.address1, address?.address2)) {
      return false;
    }
  }

  return true;
}

function optionMatchesPattern(
  title: string | null | undefined,
  pattern: string,
): boolean {
  const cleaned = pattern.trim();
  if (!cleaned || cleaned === "*") return true;
  const optionTitle = (title ?? "").toLowerCase();
  return optionTitle.includes(cleaned.toLowerCase());
}

export function cartDeliveryOptionsTransformRun(
  input: DeliveryCustomizationInput,
): CartDeliveryOptionsTransformRunResult {
  const rawConfig = input.deliveryCustomization?.metafield?.jsonValue;
  if (!rawConfig || typeof rawConfig !== "object") {
    return { operations: [] };
  }

  const config = rawConfig as DeliveryConfig;
  if (config.enabled === false) {
    return { operations: [] };
  }

  const rules = Array.isArray(config.rules)
    ? config.rules.filter((r) => r && r.enabled !== false)
    : [];
  if (rules.length === 0) {
    return { operations: [] };
  }

  const subtotal = Number.parseFloat(input.cart.cost.subtotalAmount.amount);
  const totalQty = input.cart.lines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  );

  const operations: DeliveryTransformOperation[] = [];
  const hiddenHandles = new Set<string>();
  const renamedHandles = new Set<string>();

  for (const group of input.cart.deliveryGroups) {
    for (const rule of rules) {
      if (
        !matchesConditions(
          rule.conditions,
          subtotal,
          totalQty,
          group.deliveryAddress,
        )
      ) {
        continue;
      }

      for (const option of group.deliveryOptions) {
        if (!optionMatchesPattern(option.title, rule.matchMethodContains)) {
          continue;
        }

        if (rule.action === "hide") {
          if (!hiddenHandles.has(option.handle)) {
            hiddenHandles.add(option.handle);
            operations.push({
              deliveryOptionHide: {
                deliveryOptionHandle: option.handle,
              },
            });
          }
        } else if (
          rule.action === "rename" &&
          rule.renameTo &&
          rule.renameTo.trim().length > 0
        ) {
          if (
            !hiddenHandles.has(option.handle) &&
            !renamedHandles.has(option.handle)
          ) {
            renamedHandles.add(option.handle);
            operations.push({
              deliveryOptionRename: {
                deliveryOptionHandle: option.handle,
                title: rule.renameTo.trim(),
              },
            });
          }
        }
      }
    }
  }

  return { operations };
}

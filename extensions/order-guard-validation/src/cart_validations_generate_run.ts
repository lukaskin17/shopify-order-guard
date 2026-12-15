export interface ValidationFunctionError {
  message: string;
  target: string;
}

export interface CartValidationsGenerateRunResult {
  operations: Array<{
    validationAdd: {
      errors: ValidationFunctionError[];
    };
  }>;
}

export interface CartValidationInput {
  buyerJourney?: {
    step?:
      | "CART_INTERACTION"
      | "CHECKOUT_INTERACTION"
      | "CHECKOUT_COMPLETION"
      | string
      | null;
  } | null;
  cart: {
    cost: {
      subtotalAmount: {
        amount: string;
        currencyCode?: string;
      };
    };
    lines: Array<{
      quantity: number;
      merchandise: {
        __typename?: string;
        id?: string;
        product?: {
          id: string;
          title: string;
        } | null;
      };
    }>;
    deliveryGroups: Array<{
      deliveryAddress?: {
        address1?: string | null;
        address2?: string | null;
        zip?: string | null;
        countryCode?: string | null;
      } | null;
    }>;
  };
  validation?: {
    metafield?: {
      jsonValue?: unknown;
    } | null;
  } | null;
}

interface ProductRule {
  productId: string;
  productTitle?: string;
  minQty?: number | null;
  maxQty?: number | null;
  multipleOf?: number | null;
}

interface ValidationConfig {
  enabled?: boolean;
  minOrderSubtotal?: number | null;
  maxOrderSubtotal?: number | null;
  minCartQuantity?: number | null;
  maxCartQuantity?: number | null;
  blockPoBox?: boolean;
  blockedZipPrefixes?: string[];
  productRules?: ProductRule[];
  messages?: {
    minSubtotal?: string;
    maxSubtotal?: string;
    minCartQty?: string;
    maxCartQty?: string;
    productMinQty?: string;
    productMaxQty?: string;
    productMultiple?: string;
    poBoxBlocked?: string;
    zipBlocked?: string;
  };
}

const PO_BOX_REGEX =
  /\b(p\.?\s*o\.?\s*box|post\s+office\s+box|pob\s+\d+|a\.?p\.?o\.?|f\.?p\.?o\.?|d\.?p\.?o\.?)\b/i;

function formatTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  let out = template;
  for (const [key, val] of Object.entries(vars)) {
    out = out.split(`{${key}}`).join(String(val));
  }
  return out;
}

function formatMoney(amount: number, currencyCode?: string): string {
  const fixed = amount.toFixed(2);
  return currencyCode ? `${currencyCode} ${fixed}` : `$${fixed}`;
}

export function isPoBoxAddress(
  address1?: string | null,
  address2?: string | null,
): boolean {
  const combined = `${address1 ?? ""} ${address2 ?? ""}`.trim();
  if (!combined) return false;
  return PO_BOX_REGEX.test(combined);
}

export function cartValidationsGenerateRun(
  input: CartValidationInput,
): CartValidationsGenerateRunResult {
  const rawConfig = input.validation?.metafield?.jsonValue;
  if (!rawConfig || typeof rawConfig !== "object") {
    return { operations: [] };
  }

  const config = rawConfig as ValidationConfig;
  if (config.enabled === false) {
    return { operations: [] };
  }

  const isCartInteraction = input.buyerJourney?.step === "CART_INTERACTION";
  const errors: ValidationFunctionError[] = [];
  const messages = config.messages ?? {};

  const subtotal = Number.parseFloat(input.cart.cost.subtotalAmount.amount);
  const currency = input.cart.cost.subtotalAmount.currencyCode;
  const totalQuantity = input.cart.lines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  );

  // 1. Order subtotal limits (minimum only blocks at checkout so buyers can build their cart)
  if (
    !isCartInteraction &&
    typeof config.minOrderSubtotal === "number" &&
    config.minOrderSubtotal > 0 &&
    !Number.isNaN(subtotal) &&
    subtotal < config.minOrderSubtotal
  ) {
    errors.push({
      target: "$.cart",
      message: formatTemplate(
        messages.minSubtotal ||
          "Minimum order subtotal is {min}. Your current subtotal is {current}.",
        {
          min: formatMoney(config.minOrderSubtotal, currency),
          current: formatMoney(subtotal, currency),
        },
      ),
    });
  }

  if (
    typeof config.maxOrderSubtotal === "number" &&
    config.maxOrderSubtotal > 0 &&
    !Number.isNaN(subtotal) &&
    subtotal > config.maxOrderSubtotal
  ) {
    errors.push({
      target: "$.cart",
      message: formatTemplate(
        messages.maxSubtotal ||
          "Maximum order subtotal is {max}. Please reduce your cart to continue.",
        {
          max: formatMoney(config.maxOrderSubtotal, currency),
          current: formatMoney(subtotal, currency),
        },
      ),
    });
  }

  // 2. Total cart quantity limits (minimum only blocks at checkout)
  if (
    !isCartInteraction &&
    typeof config.minCartQuantity === "number" &&
    config.minCartQuantity > 0 &&
    totalQuantity < config.minCartQuantity
  ) {
    errors.push({
      target: "$.cart",
      message: formatTemplate(
        messages.minCartQty ||
          "Please add at least {min} items to your cart before checking out (currently {current}).",
        {
          min: config.minCartQuantity,
          current: totalQuantity,
        },
      ),
    });
  }

  if (
    typeof config.maxCartQuantity === "number" &&
    config.maxCartQuantity > 0 &&
    totalQuantity > config.maxCartQuantity
  ) {
    errors.push({
      target: "$.cart",
      message: formatTemplate(
        messages.maxCartQty ||
          "Maximum {max} total items allowed per order (currently {current}).",
        {
          max: config.maxCartQuantity,
          current: totalQuantity,
        },
      ),
    });
  }

  // 3. Per-product MOQ, Max Qty, and Case-Pack Multiples (aggregates across variants)
  const productRules = Array.isArray(config.productRules)
    ? config.productRules
    : [];
  if (productRules.length > 0) {
    const ruleByProductId = new Map<string, ProductRule>();
    for (const rule of productRules) {
      if (rule.productId) {
        ruleByProductId.set(rule.productId, rule);
      }
    }

    const qtyByProduct = new Map<
      string,
      { qty: number; title: string; firstLineIndex: number }
    >();

    input.cart.lines.forEach((line, idx) => {
      const product = line.merchandise?.product;
      if (!product?.id) return;
      const existing = qtyByProduct.get(product.id);
      if (existing) {
        existing.qty += line.quantity;
      } else {
        qtyByProduct.set(product.id, {
          qty: line.quantity,
          title: product.title || "This product",
          firstLineIndex: idx,
        });
      }
    });

    for (const [productId, stats] of qtyByProduct.entries()) {
      const rule = ruleByProductId.get(productId);
      if (!rule) continue;

      const target = `$.cart.lines[${stats.firstLineIndex}].quantity`;
      const productLabel = rule.productTitle || stats.title;

      if (
        !isCartInteraction &&
        typeof rule.minQty === "number" &&
        rule.minQty > 0 &&
        stats.qty < rule.minQty
      ) {
        errors.push({
          target,
          message: formatTemplate(
            messages.productMinQty ||
              "{product} requires a minimum quantity of {min} (currently {current}).",
            {
              product: productLabel,
              min: rule.minQty,
              current: stats.qty,
            },
          ),
        });
      }

      if (
        typeof rule.maxQty === "number" &&
        rule.maxQty > 0 &&
        stats.qty > rule.maxQty
      ) {
        errors.push({
          target,
          message: formatTemplate(
            messages.productMaxQty ||
              "{product} is limited to a maximum of {max} per order (currently {current}).",
            {
              product: productLabel,
              max: rule.maxQty,
              current: stats.qty,
            },
          ),
        });
      }

      if (
        !isCartInteraction &&
        typeof rule.multipleOf === "number" &&
        rule.multipleOf > 1 &&
        stats.qty % rule.multipleOf !== 0
      ) {
        errors.push({
          target,
          message: formatTemplate(
            messages.productMultiple ||
              "{product} must be ordered in multiples of {multiple} (currently {current}).",
            {
              product: productLabel,
              multiple: rule.multipleOf,
              current: stats.qty,
            },
          ),
        });
      }
    }
  }

  // 4. PO Box & Blocked ZIP prefix rules (checkout only)
  if (!isCartInteraction) {
    const blockedPrefixes = Array.isArray(config.blockedZipPrefixes)
      ? config.blockedZipPrefixes
          .map((p) => p.trim().toUpperCase())
          .filter(Boolean)
      : [];

    input.cart.deliveryGroups.forEach((group, groupIndex) => {
      const addr = group.deliveryAddress;
      if (!addr) return;

      if (config.blockPoBox && isPoBoxAddress(addr.address1, addr.address2)) {
        errors.push({
          target: `$.cart.deliveryGroups[${groupIndex}].deliveryAddress.address1`,
          message:
            messages.poBoxBlocked ||
            "We cannot ship to P.O. Box, APO, or FPO addresses. Please enter a street address.",
        });
      }

      if (blockedPrefixes.length > 0 && addr.zip) {
        const normalizedZip = addr.zip.trim().toUpperCase();
        const matched = blockedPrefixes.some((prefix) =>
          normalizedZip.startsWith(prefix),
        );
        if (matched) {
          errors.push({
            target: `$.cart.deliveryGroups[${groupIndex}].deliveryAddress.zip`,
            message: formatTemplate(
              messages.zipBlocked ||
                "Shipping is currently unavailable for postal/ZIP code {zip}.",
              { zip: addr.zip.trim() },
            ),
          });
        }
      }
    });
  }

  if (errors.length === 0) {
    return { operations: [] };
  }

  return {
    operations: [
      {
        validationAdd: {
          errors,
        },
      },
    ],
  };
}

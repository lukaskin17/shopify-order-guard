import { useEffect, useState } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getDeliveryState,
  getShopSummary,
  getStoreProducts,
  getValidationState,
  saveValidationConfig,
} from "../services/shopify-functions.server";
import {
  countActiveDeliveryRules,
  countActiveValidationRules,
  DEFAULT_VALIDATION_MESSAGES,
  type ProductRule,
  type ValidationConfig,
} from "../types/rules";
import {
  cardDividerStyle,
  checkboxRowStyle,
  fieldGroupStyle,
  fieldRowStyle,
  helpTextStyle,
  inputStyle,
  labelStyle,
} from "../styles/admin-form";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const [shop, state, products] = await Promise.all([
    getShopSummary(admin),
    getValidationState(admin),
    getStoreProducts(admin),
  ]);
  return { shop, state, products };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const raw = formData.get("config");
  if (typeof raw !== "string") {
    return { ok: false, errors: ["Invalid rule payload."], requiresUpgrade: false };
  }

  let parsed: ValidationConfig;
  try {
    parsed = JSON.parse(raw) as ValidationConfig;
  } catch {
    return {
      ok: false,
      errors: ["Could not parse configuration JSON."],
      requiresUpgrade: false,
    };
  }

  // Enforce Free plan limit: 1 active rule total across Cart & Shipping
  const [shop, deliveryState] = await Promise.all([
    getShopSummary(admin),
    getDeliveryState(admin),
  ]);
  const newCartCount = parsed.enabled ? countActiveValidationRules(parsed) : 0;
  const existingDeliveryCount = deliveryState.enabled
    ? countActiveDeliveryRules(deliveryState.config)
    : 0;

  if (shop.planName === "Free" && newCartCount + existingDeliveryCount > 1) {
    return {
      ok: false,
      requiresUpgrade: true,
      errors: [
        "Your Free plan includes 1 active rule across Cart and Shipping. Upgrade to Pro ($12.99/mo, 7-day free trial) for unlimited MOQ, case-pack, PO Box, and shipping rules.",
      ],
    };
  }

  const result = await saveValidationConfig(admin, parsed);
  if (result.errors.length > 0) {
    return { ok: false, errors: result.errors, requiresUpgrade: false };
  }
  return {
    ok: true,
    errors: [],
    requiresUpgrade: false,
    validationId: result.validationId,
  };
};

function parseNullableNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export default function CartRulesPage() {
  const { shop, state, products } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const [config, setConfig] = useState<ValidationConfig>(state.config);
  const [zipText, setZipText] = useState<string>(
    state.config.blockedZipPrefixes.join(", "),
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id ?? "",
  );

  const isSaving =
    fetcher.state === "submitting" || fetcher.state === "loading";

  useEffect(() => {
    if (fetcher.data?.ok) {
      shopify.toast.show("Cart & checkout rules synced to Shopify");
    }
  }, [fetcher.data, shopify]);

  const handleSave = () => {
    const cleanedPrefixes = zipText
      .split(",")
      .map((z) => z.trim())
      .filter(Boolean);

    const payload: ValidationConfig = {
      ...config,
      blockedZipPrefixes: cleanedPrefixes,
    };

    const form = new FormData();
    form.set("config", JSON.stringify(payload));
    fetcher.submit(form, { method: "POST" });
  };

  const handleAddProductFromDropdown = () => {
    const product = products.find((p) => p.id === selectedProductId);
    if (!product) return;
    if (config.productRules.some((r) => r.productId === product.id)) {
      shopify.toast.show("Rule already exists for this product");
      return;
    }
    const newRule: ProductRule = {
      id: `pr_${Date.now()}`,
      productId: product.id,
      productTitle: product.title,
      minQty: 2,
      maxQty: null,
      multipleOf: null,
    };
    setConfig((prev) => ({
      ...prev,
      productRules: [...prev.productRules, newRule],
    }));
  };

  const handlePickProductModal = async () => {
    try {
      const picked = await shopify.resourcePicker({
        type: "product",
        multiple: false,
      });
      if (!picked || picked.length === 0) return;
      const item = picked[0] as { id: string; title: string };
      if (config.productRules.some((r) => r.productId === item.id)) {
        shopify.toast.show("Rule already exists for this product");
        return;
      }
      setConfig((prev) => ({
        ...prev,
        productRules: [
          ...prev.productRules,
          {
            id: `pr_${Date.now()}`,
            productId: item.id,
            productTitle: item.title,
            minQty: 2,
            maxQty: null,
            multipleOf: null,
          },
        ],
      }));
    } catch {
      shopify.toast.show("Use the product dropdown to add a product rule");
    }
  };

  const updateProductRule = (
    id: string,
    patch: Partial<Pick<ProductRule, "minQty" | "maxQty" | "multipleOf">>,
  ) => {
    setConfig((prev) => ({
      ...prev,
      productRules: prev.productRules.map((r) =>
        r.id === id ? { ...r, ...patch } : r,
      ),
    }));
  };

  const removeProductRule = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      productRules: prev.productRules.filter((r) => r.id !== id),
    }));
  };

  return (
    <s-page heading="Cart, MOQ & Address Rules">
      <s-button
        slot="primary-action"
        onClick={handleSave}
        {...(isSaving ? { loading: true } : {})}
      >
        Save &amp; Sync to Checkout
      </s-button>

      {fetcher.data && !fetcher.data.ok && fetcher.data.errors.length > 0 && (
        <s-banner
          tone={fetcher.data.requiresUpgrade ? "warning" : "critical"}
          heading={
            fetcher.data.requiresUpgrade
              ? "Upgrade required for multiple rules"
              : "Could not save validation rules"
          }
        >
          <s-unordered-list>
            {fetcher.data.errors.map((err, i) => (
              <s-list-item key={i}>{err}</s-list-item>
            ))}
          </s-unordered-list>
          {fetcher.data.requiresUpgrade && (
            <div style={{ marginTop: "8px" }}>
              <s-button href="/app/billing">
                Upgrade to Pro ($12.99/mo)
              </s-button>
            </div>
          )}
        </s-banner>
      )}

      {!state.functionDeployed && (
        <s-banner
          tone="warning"
          heading="Validation Function not yet deployed on this store"
        >
          <s-paragraph>
            Run <code>shopify app dev</code> or <code>shopify app deploy</code>{" "}
            so Shopify registers the <code>order-guard-validation</code>{" "}
            function before saving.
          </s-paragraph>
        </s-banner>
      )}

      <s-section heading="Activation Status">
        <label style={checkboxRowStyle}>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, enabled: e.target.checked }))
            }
          />
          <span>
            Enable Cart &amp; Checkout Validation rules live on {shop.name}
          </span>
        </label>
        <p style={helpTextStyle}>
          Safe-fail mode is enabled: if Shopify ever encounters a timeout,
          customers are never accidentally blocked from checking out.
        </p>
      </s-section>

      <s-section heading="Order Subtotal & Total Quantity Limits">
        <div style={fieldRowStyle}>
          <div style={fieldGroupStyle}>
            <label style={labelStyle} htmlFor="minSubtotal">
              Min Order Subtotal ({shop.currencyCode})
            </label>
            <input
              id="minSubtotal"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 50.00"
              style={inputStyle}
              value={config.minOrderSubtotal ?? ""}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  minOrderSubtotal: parseNullableNumber(e.target.value),
                }))
              }
            />
            <span style={helpTextStyle}>Leave blank for no minimum.</span>
          </div>

          <div style={fieldGroupStyle}>
            <label style={labelStyle} htmlFor="maxSubtotal">
              Max Order Subtotal ({shop.currencyCode})
            </label>
            <input
              id="maxSubtotal"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 5000.00"
              style={inputStyle}
              value={config.maxOrderSubtotal ?? ""}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxOrderSubtotal: parseNullableNumber(e.target.value),
                }))
              }
            />
            <span style={helpTextStyle}>Useful for fraud &amp; B2B caps.</span>
          </div>

          <div style={fieldGroupStyle}>
            <label style={labelStyle} htmlFor="minCartQty">
              Min Total Items in Cart
            </label>
            <input
              id="minCartQty"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 3"
              style={inputStyle}
              value={config.minCartQuantity ?? ""}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  minCartQuantity: parseNullableNumber(e.target.value),
                }))
              }
            />
          </div>

          <div style={fieldGroupStyle}>
            <label style={labelStyle} htmlFor="maxCartQty">
              Max Total Items in Cart
            </label>
            <input
              id="maxCartQty"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 50"
              style={inputStyle}
              value={config.maxCartQuantity ?? ""}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxCartQuantity: parseNullableNumber(e.target.value),
                }))
              }
            />
          </div>
        </div>
      </s-section>

      <s-section heading="Per-Product MOQ, Max Qty & Case-Pack Multiples">
        <s-paragraph>
          Quantities are summed across all variants of a product (ideal for
          wholesale MOQs and case-pack multiples like 6, 12, or 24).
        </s-paragraph>

        <s-stack direction="inline" gap="small">
          <s-button onClick={handlePickProductModal} variant="secondary">
            Browse Products
          </s-button>
          {products.length > 0 && (
            <>
              <select
                aria-label="Select product"
                style={{ ...inputStyle, width: "auto", minWidth: "220px" }}
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <s-button
                onClick={handleAddProductFromDropdown}
                variant="tertiary"
              >
                Add Selected
              </s-button>
            </>
          )}
        </s-stack>

        {config.productRules.length === 0 ? (
          <p style={{ ...helpTextStyle, marginTop: "12px" }}>
            No per-product rules yet. Click &ldquo;Browse Products&rdquo; above
            to set a product MOQ, max quantity, or case-pack multiple.
          </p>
        ) : (
          <div style={{ marginTop: "12px", display: "grid", gap: "12px" }}>
            {config.productRules.map((rule) => (
              <s-box
                key={rule.id}
                padding="base"
                borderWidth="base"
                borderRadius="base"
                background="subdued"
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                  }}
                >
                  <strong>{rule.productTitle}</strong>
                  <s-button
                    variant="tertiary"
                    tone="critical"
                    onClick={() => removeProductRule(rule.id)}
                  >
                    Remove
                  </s-button>
                </div>
                <div style={fieldRowStyle}>
                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>Min Qty (MOQ)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="e.g. 6"
                      style={inputStyle}
                      value={rule.minQty ?? ""}
                      onChange={(e) =>
                        updateProductRule(rule.id, {
                          minQty: parseNullableNumber(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>Max Qty</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="e.g. 100"
                      style={inputStyle}
                      value={rule.maxQty ?? ""}
                      onChange={(e) =>
                        updateProductRule(rule.id, {
                          maxQty: parseNullableNumber(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>Case-Pack Multiple Of</label>
                    <input
                      type="number"
                      min="2"
                      step="1"
                      placeholder="e.g. 6 or 12"
                      style={inputStyle}
                      value={rule.multipleOf ?? ""}
                      onChange={(e) =>
                        updateProductRule(rule.id, {
                          multipleOf: parseNullableNumber(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
              </s-box>
            ))}
          </div>
        )}
      </s-section>

      <s-section heading="Address & ZIP Code Protection">
        <div style={{ display: "grid", gap: "12px" }}>
          <label style={checkboxRowStyle}>
            <input
              type="checkbox"
              checked={config.blockPoBox}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, blockPoBox: e.target.checked }))
              }
            />
            <span>
              Block P.O. Box, Post Office Box, APO, FPO &amp; DPO shipping
              addresses
            </span>
          </label>

          <div style={fieldGroupStyle}>
            <label style={labelStyle} htmlFor="blockedZips">
              Blocked Postal / ZIP Code Prefixes (comma-separated)
            </label>
            <input
              id="blockedZips"
              type="text"
              placeholder="e.g. 995, 967, 006, BT"
              style={inputStyle}
              value={zipText}
              onChange={(e) => setZipText(e.target.value)}
            />
            <span style={helpTextStyle}>
              Matches any destination ZIP/postal code starting with these
              prefixes (case-insensitive).
            </span>
          </div>
        </div>
      </s-section>

      <s-section heading="Custom Checkout Error Messages">
        <p style={helpTextStyle}>
          Placeholders supported: <code>{"{min}"}</code>, <code>{"{max}"}</code>
          , <code>{"{current}"}</code>, <code>{"{product}"}</code>,{" "}
          <code>{"{multiple}"}</code>, <code>{"{zip}"}</code>.
        </p>
        <div style={cardDividerStyle} />
        <div style={{ display: "grid", gap: "10px" }}>
          {(
            [
              ["minSubtotal", "Min Subtotal Error"],
              ["maxSubtotal", "Max Subtotal Error"],
              ["minCartQty", "Min Cart Quantity Error"],
              ["maxCartQty", "Max Cart Quantity Error"],
              ["productMinQty", "Product MOQ Error"],
              ["productMaxQty", "Product Max Qty Error"],
              ["productMultiple", "Case-Pack Multiple Error"],
              ["poBoxBlocked", "P.O. Box Blocked Error"],
              ["zipBlocked", "Blocked ZIP Prefix Error"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} style={fieldGroupStyle}>
              <label style={labelStyle} htmlFor={`msg_${key}`}>
                {label}
              </label>
              <input
                id={`msg_${key}`}
                type="text"
                style={inputStyle}
                value={config.messages[key] ?? DEFAULT_VALIDATION_MESSAGES[key]}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    messages: {
                      ...prev.messages,
                      [key]: e.target.value,
                    },
                  }))
                }
              />
            </div>
          ))}
        </div>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

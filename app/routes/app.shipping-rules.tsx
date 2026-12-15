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
  getValidationState,
  saveDeliveryConfig,
} from "../services/shopify-functions.server";
import {
  countActiveDeliveryRules,
  countActiveValidationRules,
  type DeliveryConfig,
  type ShippingRule,
} from "../types/rules";
import {
  checkboxRowStyle,
  fieldGroupStyle,
  fieldRowStyle,
  helpTextStyle,
  inputStyle,
  labelStyle,
} from "../styles/admin-form";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const [shop, state] = await Promise.all([
    getShopSummary(admin),
    getDeliveryState(admin),
  ]);
  return { shop, state };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const raw = formData.get("config");
  if (typeof raw !== "string") {
    return {
      ok: false,
      errors: ["Invalid delivery rule payload."],
      requiresUpgrade: false,
    };
  }

  let parsed: DeliveryConfig;
  try {
    parsed = JSON.parse(raw) as DeliveryConfig;
  } catch {
    return {
      ok: false,
      errors: ["Could not parse configuration JSON."],
      requiresUpgrade: false,
    };
  }

  // Enforce Free plan limit: 1 active rule total across Cart & Shipping
  const [shop, validationState] = await Promise.all([
    getShopSummary(admin),
    getValidationState(admin),
  ]);
  const newDeliveryCount = parsed.enabled ? countActiveDeliveryRules(parsed) : 0;
  const existingCartCount = validationState.enabled
    ? countActiveValidationRules(validationState.config)
    : 0;

  if (shop.planName === "Free" && newDeliveryCount + existingCartCount > 1) {
    return {
      ok: false,
      requiresUpgrade: true,
      errors: [
        "Your Free plan includes 1 active rule across Cart and Shipping. Upgrade to Pro ($12.99/mo, 7-day free trial) for unlimited shipping and checkout rules.",
      ],
    };
  }

  const result = await saveDeliveryConfig(admin, parsed);
  if (result.errors.length > 0) {
    return { ok: false, errors: result.errors, requiresUpgrade: false };
  }
  return {
    ok: true,
    errors: [],
    requiresUpgrade: false,
    customizationId: result.customizationId,
  };
};

function parseNullableNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function splitCsv(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function createBlankRule(): ShippingRule {
  return {
    id: `sr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: "New Shipping Rule",
    enabled: true,
    action: "hide",
    matchMethodContains: "Express",
    renameTo: "",
    conditions: {
      minSubtotal: null,
      maxSubtotal: null,
      minTotalQuantity: null,
      maxTotalQuantity: null,
      countryCodes: [],
      zipPrefixes: [],
      onlyWhenPoBox: false,
    },
  };
}

export default function ShippingRulesPage() {
  const { shop, state } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const [config, setConfig] = useState<DeliveryConfig>(state.config);

  const isSaving =
    fetcher.state === "submitting" || fetcher.state === "loading";

  useEffect(() => {
    if (fetcher.data?.ok) {
      shopify.toast.show("Shipping rules synced to Shopify Checkout");
    }
  }, [fetcher.data, shopify]);

  const handleSave = () => {
    const form = new FormData();
    form.set("config", JSON.stringify(config));
    fetcher.submit(form, { method: "POST" });
  };

  const addRule = (rule: ShippingRule) => {
    setConfig((prev) => ({ ...prev, rules: [...prev.rules, rule] }));
  };

  const updateRule = (id: string, updater: (r: ShippingRule) => ShippingRule) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === id ? updater(r) : r)),
    }));
  };

  const removeRule = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== id),
    }));
  };

  const addPoBoxPreset = () => {
    addRule({
      ...createBlankRule(),
      name: "Hide FedEx/UPS/Express for P.O. Boxes",
      action: "hide",
      matchMethodContains: "Express",
      conditions: {
        minSubtotal: null,
        maxSubtotal: null,
        minTotalQuantity: null,
        maxTotalQuantity: null,
        countryCodes: [],
        zipPrefixes: [],
        onlyWhenPoBox: true,
      },
    });
  };

  const addFreeShippingThresholdPreset = () => {
    addRule({
      ...createBlankRule(),
      name: "Hide Free Shipping under $75",
      action: "hide",
      matchMethodContains: "Free",
      conditions: {
        minSubtotal: null,
        maxSubtotal: 74.99,
        minTotalQuantity: null,
        maxTotalQuantity: null,
        countryCodes: [],
        zipPrefixes: [],
        onlyWhenPoBox: false,
      },
    });
  };

  const addRemoteZipRenamePreset = () => {
    addRule({
      ...createBlankRule(),
      name: "Add Transit Notice for Remote ZIPs",
      action: "rename",
      matchMethodContains: "Standard",
      renameTo: "Standard Shipping (5-7 Business Days — Remote Area)",
      conditions: {
        minSubtotal: null,
        maxSubtotal: null,
        minTotalQuantity: null,
        maxTotalQuantity: null,
        countryCodes: ["US"],
        zipPrefixes: ["995", "967"],
        onlyWhenPoBox: false,
      },
    });
  };

  return (
    <s-page heading="Shipping & Delivery Rules">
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
              : "Could not save shipping rules"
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
          heading="Delivery Customization Function not yet deployed on this store"
        >
          <s-paragraph>
            Run <code>shopify app dev</code> or <code>shopify app deploy</code>{" "}
            so Shopify registers the <code>order-guard-delivery</code> function
            before saving.
          </s-paragraph>
        </s-banner>
      )}

      <s-section heading="Activation & Quick Presets">
        <label style={checkboxRowStyle}>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, enabled: e.target.checked }))
            }
          />
          <span>
            Enable Shipping &amp; Delivery Customization live on {shop.name}
          </span>
        </label>

        <div style={{ marginTop: "12px" }}>
          <s-stack direction="inline" gap="small">
            <s-button onClick={() => addRule(createBlankRule())}>
              + Add Blank Rule
            </s-button>
            <s-button variant="secondary" onClick={addPoBoxPreset}>
              Preset: Hide Express on P.O. Box
            </s-button>
            <s-button
              variant="secondary"
              onClick={addFreeShippingThresholdPreset}
            >
              Preset: Hide Free Shipping &lt; $75
            </s-button>
            <s-button variant="secondary" onClick={addRemoteZipRenamePreset}>
              Preset: Rename for Remote ZIPs
            </s-button>
          </s-stack>
        </div>
      </s-section>

      <s-section heading={`Configured Rules (${config.rules.length})`}>
        {config.rules.length === 0 ? (
          <s-paragraph>
            No shipping rules configured yet. Use one of the presets above or
            click <strong>+ Add Blank Rule</strong> to get started.
          </s-paragraph>
        ) : (
          <div style={{ display: "grid", gap: "16px" }}>
            {config.rules.map((rule) => (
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
                    marginBottom: "10px",
                  }}
                >
                  <label style={checkboxRowStyle}>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          enabled: e.target.checked,
                        }))
                      }
                    />
                    <strong>{rule.name || "Untitled Rule"}</strong>
                  </label>
                  <s-button
                    variant="tertiary"
                    tone="critical"
                    onClick={() => removeRule(rule.id)}
                  >
                    Delete Rule
                  </s-button>
                </div>

                <div style={fieldRowStyle}>
                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>Rule Name</label>
                    <input
                      type="text"
                      style={inputStyle}
                      value={rule.name}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          name: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>Action</label>
                    <select
                      style={inputStyle}
                      value={rule.action}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          action: e.target.value as "hide" | "rename",
                        }))
                      }
                    >
                      <option value="hide">Hide shipping method</option>
                      <option value="rename">Rename shipping method</option>
                    </select>
                  </div>

                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>
                      Match Method Title Contains
                    </label>
                    <input
                      type="text"
                      placeholder='e.g. "Express", "Free", or "*" for all'
                      style={inputStyle}
                      value={rule.matchMethodContains}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          matchMethodContains: e.target.value,
                        }))
                      }
                    />
                  </div>

                  {rule.action === "rename" && (
                    <div style={fieldGroupStyle}>
                      <label style={labelStyle}>New Display Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Standard (5-7 Business Days)"
                        style={inputStyle}
                        value={rule.renameTo}
                        onChange={(e) =>
                          updateRule(rule.id, (r) => ({
                            ...r,
                            renameTo: e.target.value,
                          }))
                        }
                      />
                    </div>
                  )}
                </div>

                <div style={{ marginTop: "12px" }}>
                  <span style={helpTextStyle}>
                    Conditions (all filled conditions must match; leave empty to
                    ignore):
                  </span>
                </div>

                <div style={{ ...fieldRowStyle, marginTop: "8px" }}>
                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>
                      Min Subtotal ({shop.currencyCode})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      style={inputStyle}
                      value={rule.conditions.minSubtotal ?? ""}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          conditions: {
                            ...r.conditions,
                            minSubtotal: parseNullableNumber(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>

                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>
                      Max Subtotal ({shop.currencyCode})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      style={inputStyle}
                      value={rule.conditions.maxSubtotal ?? ""}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          conditions: {
                            ...r.conditions,
                            maxSubtotal: parseNullableNumber(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>

                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>Min Total Quantity</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      style={inputStyle}
                      value={rule.conditions.minTotalQuantity ?? ""}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          conditions: {
                            ...r.conditions,
                            minTotalQuantity: parseNullableNumber(
                              e.target.value,
                            ),
                          },
                        }))
                      }
                    />
                  </div>

                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>
                      Country Codes (ISO-2, comma-separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. US, CA, GB"
                      style={inputStyle}
                      value={rule.conditions.countryCodes.join(", ")}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          conditions: {
                            ...r.conditions,
                            countryCodes: splitCsv(e.target.value).map((c) =>
                              c.toUpperCase(),
                            ),
                          },
                        }))
                      }
                    />
                  </div>

                  <div style={fieldGroupStyle}>
                    <label style={labelStyle}>
                      ZIP / Postal Prefixes (comma-separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 995, 967"
                      style={inputStyle}
                      value={rule.conditions.zipPrefixes.join(", ")}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          conditions: {
                            ...r.conditions,
                            zipPrefixes: splitCsv(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>
                </div>

                <div style={{ marginTop: "10px" }}>
                  <label style={checkboxRowStyle}>
                    <input
                      type="checkbox"
                      checked={rule.conditions.onlyWhenPoBox}
                      onChange={(e) =>
                        updateRule(rule.id, (r) => ({
                          ...r,
                          conditions: {
                            ...r.conditions,
                            onlyWhenPoBox: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Only apply when shipping address is a P.O. Box / APO / FPO
                    </span>
                  </label>
                </div>
              </s-box>
            ))}
          </div>
        )}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

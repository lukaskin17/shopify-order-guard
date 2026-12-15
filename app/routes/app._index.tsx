import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getDeliveryState,
  getShopSummary,
  getValidationState,
} from "../services/shopify-functions.server";
import {
  countActiveDeliveryRules,
  countActiveValidationRules,
} from "../types/rules";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const [shop, validation, delivery] = await Promise.all([
    getShopSummary(admin),
    getValidationState(admin),
    getDeliveryState(admin),
  ]);

  return {
    shop,
    validation: {
      isCreated: Boolean(validation.validationId),
      enabled: validation.enabled,
      functionDeployed: validation.functionDeployed,
      activeRules: countActiveValidationRules(validation.config),
    },
    delivery: {
      isCreated: Boolean(delivery.customizationId),
      enabled: delivery.enabled,
      functionDeployed: delivery.functionDeployed,
      activeRules: countActiveDeliveryRules(delivery.config),
    },
  };
};

export default function OverviewPage() {
  const { shop, validation, delivery } = useLoaderData<typeof loader>();
  const totalRules = validation.activeRules + delivery.activeRules;

  return (
    <s-page heading="OrderGuard: MOQ & Cart Rules">
      <s-button slot="primary-action" href="/app/cart-rules">
        Configure Cart Rules
      </s-button>

      <s-section heading="Native Checkout Protection">
        <s-paragraph>
          OrderGuard runs 100% natively on Shopify&apos;s edge infrastructure
          using Shopify Functions — zero theme edits, zero storefront scripts,
          and instant checkout enforcement across all Shopify plans.
        </s-paragraph>
      </s-section>

      <s-section heading="Active Modules">
        <s-stack direction="block" gap="base">
          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background="subdued"
          >
            <s-stack direction="block" gap="small">
              <s-stack direction="inline" gap="small">
                <s-heading>1. Cart, MOQ &amp; Address Validation</s-heading>
                <s-badge tone={validation.enabled ? "success" : "neutral"}>
                  {validation.enabled ? "Active" : "Not Activated"}
                </s-badge>
              </s-stack>
              <s-paragraph>
                Enforce minimum/maximum order subtotals, total cart quantity
                limits, per-product MOQ &amp; case-pack multiples (e.g. buy in
                packs of 6 or 12), P.O. Box blocking, and ZIP prefix
                restrictions directly in cart and checkout.
              </s-paragraph>
              <s-paragraph>
                <s-text>
                  Configured rules: {validation.activeRules} &middot; Function
                  status:{" "}
                  {validation.functionDeployed
                    ? "Installed on store"
                    : "Deploy app extensions to activate"}
                </s-text>
              </s-paragraph>
              <s-stack direction="inline" gap="small">
                <s-button href="/app/cart-rules">
                  {validation.isCreated
                    ? "Manage Cart & MOQ Rules"
                    : "Set Up Cart & MOQ Rules"}
                </s-button>
              </s-stack>
            </s-stack>
          </s-box>

          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background="subdued"
          >
            <s-stack direction="block" gap="small">
              <s-stack direction="inline" gap="small">
                <s-heading>2. Shipping &amp; Delivery Customization</s-heading>
                <s-badge tone={delivery.enabled ? "success" : "neutral"}>
                  {delivery.enabled ? "Active" : "Not Activated"}
                </s-badge>
              </s-stack>
              <s-paragraph>
                Dynamically hide or rename checkout shipping options based on
                subtotal, total quantity, destination country, ZIP/postal
                prefixes, or P.O. Box addresses.
              </s-paragraph>
              <s-paragraph>
                <s-text>
                  Active rules: {delivery.activeRules} &middot; Function status:{" "}
                  {delivery.functionDeployed
                    ? "Installed on store"
                    : "Deploy app extensions to activate"}
                </s-text>
              </s-paragraph>
              <s-stack direction="inline" gap="small">
                <s-button href="/app/shipping-rules">
                  {delivery.isCreated
                    ? "Manage Shipping Rules"
                    : "Set Up Shipping Rules"}
                </s-button>
              </s-stack>
            </s-stack>
          </s-box>
        </s-stack>
      </s-section>

      <s-section heading="Quick Start Checklist">
        <s-unordered-list>
          <s-list-item>
            <s-text>
              Step 1: Open{" "}
              <s-link href="/app/cart-rules">Cart &amp; MOQ Rules</s-link>, set
              a minimum subtotal, product MOQ, or PO Box blocker, and click{" "}
              <strong>Save &amp; Sync to Checkout</strong>.
            </s-text>
          </s-list-item>
          <s-list-item>
            <s-text>
              Step 2: Open{" "}
              <s-link href="/app/shipping-rules">Shipping Rules</s-link> to hide
              or rename delivery options for specific ZIP codes, countries, or
              order totals.
            </s-text>
          </s-list-item>
          <s-list-item>
            <s-text>
              Step 3: Test in your storefront checkout — rules execute in
              sub-5ms on Shopify&apos;s servers with zero theme modifications.
            </s-text>
          </s-list-item>
        </s-unordered-list>
      </s-section>

      <s-section slot="aside" heading="Store & Plan">
        <s-stack direction="block" gap="small">
          <s-paragraph>
            <s-text>Store: {shop.name}</s-text>
          </s-paragraph>
          <s-paragraph>
            <s-text>Currency: {shop.currencyCode}</s-text>
          </s-paragraph>
          <s-paragraph>
            <s-text>
              Plan: {shop.planName}
              {shop.isDevStore ? " (Development Store)" : ""}
            </s-text>
          </s-paragraph>
          <s-paragraph>
            <s-text>Total active rules: {totalRules}</s-text>
          </s-paragraph>
          <s-button href="/app/billing" variant="secondary">
            View Plans &amp; Upgrade
          </s-button>
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="Privacy & Performance">
        <s-unordered-list>
          <s-list-item>Zero customer PII stored off-Shopify</s-list-item>
          <s-list-item>No theme code injection or slow JS tags</s-list-item>
          <s-list-item>
            Safe-fail checkout mode (never locks out buyers)
          </s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

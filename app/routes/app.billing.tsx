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

const APP_HANDLE = "order-guard-moq-checkout-rules";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const [shop, validation, delivery] = await Promise.all([
    getShopSummary(admin),
    getValidationState(admin),
    getDeliveryState(admin),
  ]);

  return {
    shop,
    activeRules:
      countActiveValidationRules(validation.config) +
      countActiveDeliveryRules(delivery.config),
    pricingUrl: shop.storeHandle
      ? `https://admin.shopify.com/store/${shop.storeHandle}/charges/${APP_HANDLE}/pricing_plans`
      : null,
  };
};

export default function BillingPage() {
  const { shop, activeRules, pricingUrl } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Plans & Billing">
      {pricingUrl && (
        <s-button
          slot="primary-action"
          href={pricingUrl}
          target="_top"
        >
          Manage Subscription in Shopify
        </s-button>
      )}

      <s-section heading="Current Subscription">
        <s-paragraph>
          Active plan:{" "}
          <strong>
            {shop.activeSubscriptionName ?? `${shop.planName} Plan`}
          </strong>{" "}
          &middot; Active rules configured: <strong>{activeRules}</strong>.
        </s-paragraph>
        <s-paragraph>
          All billing is handled natively through Shopify Managed Pricing —
          transparent charges on your Shopify invoice, 7-day free trial on paid
          tiers, cancel anytime.
        </s-paragraph>
      </s-section>

      <s-section heading="Available Plans">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "12px",
          }}
        >
          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background="subdued"
          >
            <s-stack direction="block" gap="small">
              <s-heading>Free — $0 / month</s-heading>
              <s-unordered-list>
                <s-list-item>1 active Cart/MOQ or Shipping rule</s-list-item>
                <s-list-item>Unlimited checkout executions</s-list-item>
                <s-list-item>100% native Shopify Functions</s-list-item>
                <s-list-item>Works on all Shopify plans</s-list-item>
              </s-unordered-list>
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
                <s-heading>Pro — $12.99 / month</s-heading>
                <s-badge tone="success">Most Popular</s-badge>
              </s-stack>
              <s-unordered-list>
                <s-list-item>Unlimited MOQ &amp; Case-Pack rules</s-list-item>
                <s-list-item>P.O. Box &amp; ZIP prefix blocking</s-list-item>
                <s-list-item>
                  Unlimited Hide &amp; Rename shipping rules
                </s-list-item>
                <s-list-item>Custom localized error messages</s-list-item>
                <s-list-item>7-day free trial</s-list-item>
              </s-unordered-list>
              {pricingUrl && (
                <s-button href={pricingUrl} target="_top">
                  Start 7-Day Free Trial
                </s-button>
              )}
            </s-stack>
          </s-box>

          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background="subdued"
          >
            <s-stack direction="block" gap="small">
              <s-heading>Plus — $29.99 / month</s-heading>
              <s-unordered-list>
                <s-list-item>Everything in Pro</s-list-item>
                <s-list-item>
                  Built for Shopify Plus &amp; high-volume B2B
                </s-list-item>
                <s-list-item>Multi-region shipping rule sets</s-list-item>
                <s-list-item>Priority email support</s-list-item>
                <s-list-item>7-day free trial</s-list-item>
              </s-unordered-list>
              {pricingUrl && (
                <s-button href={pricingUrl} target="_top" variant="secondary">
                  Select Plus Plan
                </s-button>
              )}
            </s-stack>
          </s-box>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

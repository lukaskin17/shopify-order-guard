import type { MetaFunction } from "react-router";

export const meta: MetaFunction = () => [
  { title: "Privacy Policy — OrderGuard: MOQ & Cart Rules" },
];

export default function PrivacyPolicyPage() {
  return (
    <main
      style={{
        maxWidth: "760px",
        margin: "40px auto",
        padding: "0 20px 60px",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        lineHeight: 1.65,
        color: "#1f2937",
      }}
    >
      <h1 style={{ fontSize: "28px", marginBottom: "8px" }}>
        Privacy Policy — OrderGuard: MOQ &amp; Cart Rules
      </h1>
      <p style={{ color: "#6b7280", marginBottom: "28px" }}>
        Last updated: December 15, 2026
      </p>

      <h2>1. Overview</h2>
      <p>
        OrderGuard: MOQ &amp; Cart Rules (&ldquo;the App&rdquo;) provides native
        Shopify Functions for cart/checkout validation and delivery
        customization to Shopify merchants. We are committed to strict data
        minimization and privacy compliance (GDPR, CCPA, and Shopify Protected
        Customer Data requirements).
      </p>

      <h2>2. Data We Collect</h2>
      <ul>
        <li>
          <strong>Merchant Authentication Data:</strong> When you install the
          App, Shopify provides an OAuth session token and basic store metadata
          (shop domain, granted scopes) stored securely in our encrypted
          database solely to authenticate Admin API requests.
        </li>
        <li>
          <strong>Rule Configuration:</strong> All checkout validation and
          shipping customization rules you configure are stored directly inside
          your own Shopify store as app-owned Shopify Metafields (
          <code>$app:order-guard</code>), not on external servers.
        </li>
        <li>
          <strong>Zero Customer PII Stored:</strong> The App does{" "}
          <strong>not</strong> collect, transmit, or persist shopper names,
          emails, phone numbers, shipping addresses, or order histories on
          external servers. Checkout rules run natively inside Shopify&apos;s
          WebAssembly Function runtime.
        </li>
      </ul>

      <h2>3. How We Use Information</h2>
      <p>
        We use merchant OAuth session data strictly to render the embedded
        Shopify Admin interface and synchronize your configured validation and
        delivery rules to your Shopify store via the Shopify Admin GraphQL API.
        We never sell, rent, or share data with third parties.
      </p>

      <h2>4. Data Retention &amp; Deletion (GDPR / Mandatory Webhooks)</h2>
      <p>
        The App implements all mandatory Shopify compliance webhooks (
        <code>customers/data_request</code>, <code>customers/redact</code>, and{" "}
        <code>shop/redact</code>), as well as <code>app/uninstalled</code>. When
        a merchant uninstalls the App, all stored OAuth session records for that
        shop are automatically deleted from our database.
      </p>

      <h2>5. Contact</h2>
      <p>
        For privacy inquiries, support, or data deletion requests, contact us
        at{" "}
        <a href="mailto:lucas.amadei@gmail.com">lucas.amadei@gmail.com</a>.
      </p>
    </main>
  );
}

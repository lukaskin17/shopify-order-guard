import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

/**
 * Mandatory Shopify GDPR webhook: customers/data_request
 * OrderGuard stores zero customer PII (all checkout/delivery rules live in shop-level Shopify metafields).
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} compliance webhook for ${shop}`);
  return new Response(null, { status: 200 });
};

import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import {
  DEFAULT_DELIVERY_CONFIG,
  DEFAULT_VALIDATION_CONFIG,
  DEFAULT_VALIDATION_MESSAGES,
  DELIVERY_FUNCTION_HANDLE,
  DELIVERY_TITLE,
  METAFIELD_KEY,
  METAFIELD_NAMESPACE,
  VALIDATION_FUNCTION_HANDLE,
  VALIDATION_TITLE,
  type DeliveryConfig,
  type ValidationConfig,
} from "../types/rules";

export interface ShopSummary {
  name: string;
  myshopifyDomain: string;
  storeHandle: string;
  currencyCode: string;
  isDevStore: boolean;
  planName: "Free" | "Pro" | "Plus";
  activeSubscriptionName: string | null;
}

export interface ValidationState {
  validationId: string | null;
  enabled: boolean;
  functionDeployed: boolean;
  config: ValidationConfig;
}

export interface DeliveryState {
  customizationId: string | null;
  enabled: boolean;
  functionDeployed: boolean;
  config: DeliveryConfig;
}

export interface StoreProductSummary {
  id: string;
  title: string;
  status: string;
}

function parseValidationConfig(raw: string | null | undefined): ValidationConfig {
  if (!raw) return { ...DEFAULT_VALIDATION_CONFIG, messages: { ...DEFAULT_VALIDATION_MESSAGES } };
  try {
    const parsed = JSON.parse(raw) as Partial<ValidationConfig>;
    return {
      enabled: parsed.enabled ?? true,
      minOrderSubtotal:
        typeof parsed.minOrderSubtotal === "number" ? parsed.minOrderSubtotal : null,
      maxOrderSubtotal:
        typeof parsed.maxOrderSubtotal === "number" ? parsed.maxOrderSubtotal : null,
      minCartQuantity:
        typeof parsed.minCartQuantity === "number" ? parsed.minCartQuantity : null,
      maxCartQuantity:
        typeof parsed.maxCartQuantity === "number" ? parsed.maxCartQuantity : null,
      blockPoBox: Boolean(parsed.blockPoBox),
      blockedZipPrefixes: Array.isArray(parsed.blockedZipPrefixes)
        ? parsed.blockedZipPrefixes.map((z) => String(z).trim()).filter(Boolean)
        : [],
      productRules: Array.isArray(parsed.productRules) ? parsed.productRules : [],
      messages: {
        ...DEFAULT_VALIDATION_MESSAGES,
        ...(parsed.messages ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_VALIDATION_CONFIG, messages: { ...DEFAULT_VALIDATION_MESSAGES } };
  }
}

function parseDeliveryConfig(raw: string | null | undefined): DeliveryConfig {
  if (!raw) return { ...DEFAULT_DELIVERY_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Partial<DeliveryConfig>;
    return {
      enabled: parsed.enabled ?? true,
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
    };
  } catch {
    return { ...DEFAULT_DELIVERY_CONFIG };
  }
}

export async function getShopSummary(admin: AdminApiContext): Promise<ShopSummary> {
  const response = await admin.graphql(
    `#graphql
      query OrderGuardShopSummary {
        shop {
          name
          myshopifyDomain
          currencyCode
          plan {
            partnerDevelopment
          }
        }
        currentAppInstallation {
          activeSubscriptions {
            id
            name
            status
            test
          }
        }
      }
    `,
  );
  const json = await response.json();
  const shop = json.data?.shop;
  const subs: Array<{ name?: string; status?: string }> =
    json.data?.currentAppInstallation?.activeSubscriptions ?? [];
  const activeSub = subs.find((s) => s.status === "ACTIVE") ?? null;

  let planName: "Free" | "Pro" | "Plus" = "Free";
  if (activeSub?.name) {
    const lower = activeSub.name.toLowerCase();
    if (lower.includes("plus") || lower.includes("unlimited") || lower.includes("scale")) {
      planName = "Plus";
    } else if (lower.includes("pro") || lower.includes("growth") || lower.includes("starter")) {
      planName = "Pro";
    }
  }

  const domain: string = shop?.myshopifyDomain ?? "";
  const storeHandle = domain.replace(/\.myshopify\.com$/i, "");

  return {
    name: shop?.name ?? "Shopify Store",
    myshopifyDomain: domain,
    storeHandle,
    currencyCode: shop?.currencyCode ?? "USD",
    isDevStore: Boolean(shop?.plan?.partnerDevelopment),
    planName,
    activeSubscriptionName: activeSub?.name ?? null,
  };
}

export async function getStoreProducts(
  admin: AdminApiContext,
): Promise<StoreProductSummary[]> {
  const response = await admin.graphql(
    `#graphql
      query OrderGuardStoreProducts {
        products(first: 50, sortKey: TITLE) {
          nodes {
            id
            title
            status
          }
        }
      }
    `,
  );
  const json = await response.json();
  const nodes: Array<{ id: string; title: string; status: string }> =
    json.data?.products?.nodes ?? [];
  return nodes;
}

export async function getValidationState(
  admin: AdminApiContext,
): Promise<ValidationState> {
  const response = await admin.graphql(
    `#graphql
      query OrderGuardGetValidationState($namespace: String!, $key: String!) {
        shopifyFunctions(first: 25) {
          nodes {
            id
            title
            apiType
          }
        }
        validations(first: 25) {
          nodes {
            id
            title
            enabled
            shopifyFunction {
              id
              title
              apiType
            }
            metafield(namespace: $namespace, key: $key) {
              id
              value
            }
          }
        }
      }
    `,
    {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: METAFIELD_KEY,
      },
    },
  );
  const json = await response.json();
  const functions: Array<{ id: string; title: string; apiType: string }> =
    json.data?.shopifyFunctions?.nodes ?? [];
  const validationFn = functions.find(
    (fn) => fn.apiType === "cart_checkout_validation",
  );

  const validations: Array<{
    id: string;
    title: string;
    enabled: boolean;
    shopifyFunction?: { id: string; apiType: string } | null;
    metafield?: { id: string; value: string } | null;
  }> = json.data?.validations?.nodes ?? [];

  const existing =
    validations.find(
      (v) =>
        v.title === VALIDATION_TITLE ||
        (validationFn && v.shopifyFunction?.id === validationFn.id),
    ) ?? null;

  return {
    validationId: existing?.id ?? null,
    enabled: existing?.enabled ?? false,
    functionDeployed: Boolean(validationFn),
    config: parseValidationConfig(existing?.metafield?.value),
  };
}

export async function saveValidationConfig(
  admin: AdminApiContext,
  config: ValidationConfig,
): Promise<{ validationId: string | null; errors: string[] }> {
  const current = await getValidationState(admin);
  const serialized = JSON.stringify(config);

  if (!current.validationId) {
    const createRes = await admin.graphql(
      `#graphql
        mutation OrderGuardCreateValidation($validation: ValidationCreateInput!) {
          validationCreate(validation: $validation) {
            validation {
              id
              enabled
            }
            userErrors {
              field
              message
            }
          }
        }
      `,
      {
        variables: {
          validation: {
            functionHandle: VALIDATION_FUNCTION_HANDLE,
            title: VALIDATION_TITLE,
            enable: config.enabled,
            blockOnFailure: false,
            metafields: [
              {
                namespace: METAFIELD_NAMESPACE,
                key: METAFIELD_KEY,
                type: "json",
                value: serialized,
              },
            ],
          },
        },
      },
    );
    const createJson = await createRes.json();
    const userErrors: Array<{ message: string }> =
      createJson.data?.validationCreate?.userErrors ?? [];
    if (userErrors.length > 0) {
      return {
        validationId: null,
        errors: userErrors.map((e) => e.message),
      };
    }
    return {
      validationId: createJson.data?.validationCreate?.validation?.id ?? null,
      errors: [],
    };
  }

  const updateRes = await admin.graphql(
    `#graphql
      mutation OrderGuardUpdateValidation($id: ID!, $validation: ValidationUpdateInput!) {
        validationUpdate(id: $id, validation: $validation) {
          validation {
            id
            enabled
          }
          userErrors {
            field
            message
          }
        }
      }
    `,
    {
      variables: {
        id: current.validationId,
        validation: {
          title: VALIDATION_TITLE,
          enable: config.enabled,
          blockOnFailure: false,
        },
      },
    },
  );
  const updateJson = await updateRes.json();
  const updateErrors: Array<{ message: string }> =
    updateJson.data?.validationUpdate?.userErrors ?? [];
  if (updateErrors.length > 0) {
    return {
      validationId: current.validationId,
      errors: updateErrors.map((e) => e.message),
    };
  }

  const mfErrors = await setOwnerMetafield(admin, current.validationId, serialized);
  return {
    validationId: current.validationId,
    errors: mfErrors,
  };
}

export async function getDeliveryState(
  admin: AdminApiContext,
): Promise<DeliveryState> {
  const response = await admin.graphql(
    `#graphql
      query OrderGuardGetDeliveryState($namespace: String!, $key: String!) {
        shopifyFunctions(first: 25) {
          nodes {
            id
            title
            apiType
          }
        }
        deliveryCustomizations(first: 25) {
          nodes {
            id
            title
            enabled
            shopifyFunction {
              id
              title
              apiType
            }
            metafield(namespace: $namespace, key: $key) {
              id
              value
            }
          }
        }
      }
    `,
    {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: METAFIELD_KEY,
      },
    },
  );
  const json = await response.json();
  const functions: Array<{ id: string; title: string; apiType: string }> =
    json.data?.shopifyFunctions?.nodes ?? [];
  const deliveryFn = functions.find(
    (fn) => fn.apiType === "delivery_customization",
  );

  const customizations: Array<{
    id: string;
    title: string;
    enabled: boolean;
    shopifyFunction?: { id: string; apiType: string } | null;
    metafield?: { id: string; value: string } | null;
  }> = json.data?.deliveryCustomizations?.nodes ?? [];

  const existing =
    customizations.find(
      (c) =>
        c.title === DELIVERY_TITLE ||
        (deliveryFn && c.shopifyFunction?.id === deliveryFn.id),
    ) ?? null;

  return {
    customizationId: existing?.id ?? null,
    enabled: existing?.enabled ?? false,
    functionDeployed: Boolean(deliveryFn),
    config: parseDeliveryConfig(existing?.metafield?.value),
  };
}

export async function saveDeliveryConfig(
  admin: AdminApiContext,
  config: DeliveryConfig,
): Promise<{ customizationId: string | null; errors: string[] }> {
  const current = await getDeliveryState(admin);
  const serialized = JSON.stringify(config);

  if (!current.customizationId) {
    const createRes = await admin.graphql(
      `#graphql
        mutation OrderGuardCreateDeliveryCustomization($deliveryCustomization: DeliveryCustomizationInput!) {
          deliveryCustomizationCreate(deliveryCustomization: $deliveryCustomization) {
            deliveryCustomization {
              id
              enabled
            }
            userErrors {
              field
              message
            }
          }
        }
      `,
      {
        variables: {
          deliveryCustomization: {
            functionHandle: DELIVERY_FUNCTION_HANDLE,
            title: DELIVERY_TITLE,
            enabled: config.enabled,
            metafields: [
              {
                namespace: METAFIELD_NAMESPACE,
                key: METAFIELD_KEY,
                type: "json",
                value: serialized,
              },
            ],
          },
        },
      },
    );
    const createJson = await createRes.json();
    const userErrors: Array<{ message: string }> =
      createJson.data?.deliveryCustomizationCreate?.userErrors ?? [];
    if (userErrors.length > 0) {
      return {
        customizationId: null,
        errors: userErrors.map((e) => e.message),
      };
    }
    return {
      customizationId:
        createJson.data?.deliveryCustomizationCreate?.deliveryCustomization
          ?.id ?? null,
      errors: [],
    };
  }

  const updateRes = await admin.graphql(
    `#graphql
      mutation OrderGuardUpdateDeliveryCustomization($id: ID!, $deliveryCustomization: DeliveryCustomizationInput!) {
        deliveryCustomizationUpdate(id: $id, deliveryCustomization: $deliveryCustomization) {
          deliveryCustomization {
            id
            enabled
          }
          userErrors {
            field
            message
          }
        }
      }
    `,
    {
      variables: {
        id: current.customizationId,
        deliveryCustomization: {
          title: DELIVERY_TITLE,
          enabled: config.enabled,
        },
      },
    },
  );
  const updateJson = await updateRes.json();
  const updateErrors: Array<{ message: string }> =
    updateJson.data?.deliveryCustomizationUpdate?.userErrors ?? [];
  if (updateErrors.length > 0) {
    return {
      customizationId: current.customizationId,
      errors: updateErrors.map((e) => e.message),
    };
  }

  const mfErrors = await setOwnerMetafield(
    admin,
    current.customizationId,
    serialized,
  );
  return {
    customizationId: current.customizationId,
    errors: mfErrors,
  };
}

async function setOwnerMetafield(
  admin: AdminApiContext,
  ownerId: string,
  jsonValue: string,
): Promise<string[]> {
  const res = await admin.graphql(
    `#graphql
      mutation OrderGuardSetMetafield($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
    `,
    {
      variables: {
        metafields: [
          {
            ownerId,
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY,
            type: "json",
            value: jsonValue,
          },
        ],
      },
    },
  );
  const json = await res.json();
  const errors: Array<{ message: string }> =
    json.data?.metafieldsSet?.userErrors ?? [];
  return errors.map((e) => e.message);
}

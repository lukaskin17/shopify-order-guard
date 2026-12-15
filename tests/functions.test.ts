import { describe, expect, it } from "vitest";
import {
  cartValidationsGenerateRun,
  isPoBoxAddress,
  type CartValidationInput,
} from "../extensions/order-guard-validation/src/cart_validations_generate_run";
import {
  cartDeliveryOptionsTransformRun,
  type DeliveryCustomizationInput,
} from "../extensions/order-guard-delivery/src/cart_delivery_options_transform_run";

function makeValidationInput(
  config: unknown,
  overrides?: Partial<CartValidationInput["cart"]>,
  step: "CART_INTERACTION" | "CHECKOUT_INTERACTION" | "CHECKOUT_COMPLETION" = "CHECKOUT_INTERACTION",
): CartValidationInput {
  return {
    buyerJourney: { step },
    cart: {
      cost: {
        subtotalAmount: {
          amount: "45.00",
          currencyCode: "USD",
        },
      },
      lines: [
        {
          quantity: 2,
          merchandise: {
            __typename: "ProductVariant",
            id: "gid://shopify/ProductVariant/1",
            product: {
              id: "gid://shopify/Product/100",
              title: "Wholesale Coffee Bag",
            },
          },
        },
      ],
      deliveryGroups: [
        {
          deliveryAddress: {
            address1: "742 Evergreen Terrace",
            address2: "",
            zip: "10001",
            countryCode: "US",
          },
        },
      ],
      ...overrides,
    },
    validation: {
      metafield: {
        jsonValue: config,
      },
    },
  };
}

function makeDeliveryInput(
  config: unknown,
  overrides?: Partial<DeliveryCustomizationInput["cart"]>,
): DeliveryCustomizationInput {
  return {
    cart: {
      cost: { subtotalAmount: { amount: "60.00" } },
      lines: [{ quantity: 4 }],
      deliveryGroups: [
        {
          deliveryAddress: {
            address1: "100 Main St",
            address2: "",
            zip: "99501",
            countryCode: "US",
            provinceCode: "AK",
          },
          deliveryOptions: [
            { handle: "opt-standard", title: "Standard Shipping", cost: { amount: "5.00" } },
            { handle: "opt-express", title: "FedEx Express 2-Day", cost: { amount: "25.00" } },
            { handle: "opt-free", title: "Free Economy Shipping", cost: { amount: "0.00" } },
          ],
        },
      ],
      ...overrides,
    },
    deliveryCustomization: {
      metafield: {
        jsonValue: config,
      },
    },
  };
}

describe("OrderGuard Cart & Checkout Validation Function", () => {
  it("returns no operations when config is missing or disabled", () => {
    expect(cartValidationsGenerateRun(makeValidationInput(null))).toEqual({
      operations: [],
    });
    expect(
      cartValidationsGenerateRun(
        makeValidationInput({ enabled: false, minOrderSubtotal: 500 }),
      ),
    ).toEqual({ operations: [] });
  });

  it("enforces minimum and maximum order subtotals", () => {
    const minRes = cartValidationsGenerateRun(
      makeValidationInput({ enabled: true, minOrderSubtotal: 100 }),
    );
    expect(minRes.operations).toHaveLength(1);
    expect(minRes.operations[0].validationAdd.errors[0].target).toBe("$.cart");
    expect(minRes.operations[0].validationAdd.errors[0].message).toContain(
      "USD 100.00",
    );

    const maxRes = cartValidationsGenerateRun(
      makeValidationInput({ enabled: true, maxOrderSubtotal: 40 }),
    );
    expect(maxRes.operations).toHaveLength(1);
    expect(maxRes.operations[0].validationAdd.errors[0].message).toContain(
      "USD 40.00",
    );
  });

  it("allows adding items during CART_INTERACTION when below minimums, while still enforcing max limits", () => {
    const cartAddRes = cartValidationsGenerateRun(
      makeValidationInput(
        {
          enabled: true,
          minOrderSubtotal: 100,
          minCartQuantity: 5,
          blockPoBox: true,
        },
        undefined,
        "CART_INTERACTION",
      ),
    );
    expect(cartAddRes).toEqual({ operations: [] });

    const cartMaxRes = cartValidationsGenerateRun(
      makeValidationInput(
        { enabled: true, maxOrderSubtotal: 40 },
        undefined,
        "CART_INTERACTION",
      ),
    );
    expect(cartMaxRes.operations).toHaveLength(1);
  });

  it("enforces total cart quantity limits", () => {
    const res = cartValidationsGenerateRun(
      makeValidationInput({ enabled: true, minCartQuantity: 5 }),
    );
    expect(res.operations[0].validationAdd.errors[0].message).toContain("5");
  });

  it("aggregates quantities across variants for product MOQ, max qty, and case-pack multiples", () => {
    const input = makeValidationInput(
      {
        enabled: true,
        productRules: [
          {
            productId: "gid://shopify/Product/100",
            productTitle: "Wholesale Coffee Bag",
            minQty: 6,
            maxQty: 24,
            multipleOf: 6,
          },
        ],
      },
      {
        lines: [
          {
            quantity: 3,
            merchandise: {
              id: "gid://shopify/ProductVariant/1",
              product: { id: "gid://shopify/Product/100", title: "Wholesale Coffee Bag" },
            },
          },
          {
            quantity: 2,
            merchandise: {
              id: "gid://shopify/ProductVariant/2",
              product: { id: "gid://shopify/Product/100", title: "Wholesale Coffee Bag" },
            },
          },
        ],
      },
    );
    // Total across 2 variants = 5 -> fails both MOQ (6) and multipleOf (6)
    const res = cartValidationsGenerateRun(input);
    const errs = res.operations[0].validationAdd.errors;
    expect(errs).toHaveLength(2);
    expect(errs[0].target).toBe("$.cart.lines[0].quantity");
    expect(errs[1].message).toContain("multiples of 6");

    // Change second variant to 3 -> total = 6 -> passes cleanly!
    input.cart.lines[1].quantity = 3;
    expect(cartValidationsGenerateRun(input)).toEqual({ operations: [] });
  });

  it("detects P.O. Box / APO / FPO addresses accurately without false positives", () => {
    expect(isPoBoxAddress("P.O. Box 442", "")).toBe(true);
    expect(isPoBoxAddress("123 Main St", "PO BOX 99")).toBe(true);
    expect(isPoBoxAddress("APO AE 09123", "")).toBe(true);
    expect(isPoBoxAddress("123 Poplar Ave", "Apt 4B")).toBe(false);

    const res = cartValidationsGenerateRun(
      makeValidationInput(
        { enabled: true, blockPoBox: true },
        {
          deliveryGroups: [
            {
              deliveryAddress: {
                address1: "PO Box 1234",
                address2: "",
                zip: "10001",
                countryCode: "US",
              },
            },
          ],
        },
      ),
    );
    expect(res.operations[0].validationAdd.errors[0].target).toBe(
      "$.cart.deliveryGroups[0].deliveryAddress.address1",
    );
  });

  it("blocks restricted ZIP/postal prefixes case-insensitively", () => {
    const res = cartValidationsGenerateRun(
      makeValidationInput(
        { enabled: true, blockedZipPrefixes: ["995", "bt"] },
        {
          deliveryGroups: [
            {
              deliveryAddress: {
                address1: "50 Belfast Rd",
                zip: "BT1 5GS",
                countryCode: "GB",
              },
            },
          ],
        },
      ),
    );
    expect(res.operations[0].validationAdd.errors[0].target).toBe(
      "$.cart.deliveryGroups[0].deliveryAddress.zip",
    );
    expect(res.operations[0].validationAdd.errors[0].message).toContain("BT1 5GS");
  });
});

describe("OrderGuard Delivery Customization Function", () => {
  it("returns no operations when disabled or empty", () => {
    expect(cartDeliveryOptionsTransformRun(makeDeliveryInput(null))).toEqual({
      operations: [],
    });
    expect(
      cartDeliveryOptionsTransformRun(
        makeDeliveryInput({ enabled: false, rules: [] }),
      ),
    ).toEqual({ operations: [] });
  });

  it("hides Free Shipping under subtotal threshold and renames Standard for remote ZIPs", () => {
    const res = cartDeliveryOptionsTransformRun(
      makeDeliveryInput({
        enabled: true,
        rules: [
          {
            id: "r1",
            name: "Hide Free < $75",
            enabled: true,
            action: "hide",
            matchMethodContains: "Free",
            conditions: { maxSubtotal: 74.99 },
          },
          {
            id: "r2",
            name: "Rename Standard for AK",
            enabled: true,
            action: "rename",
            matchMethodContains: "Standard",
            renameTo: "Standard (5-7 Days - Alaska)",
            conditions: { countryCodes: ["US"], zipPrefixes: ["995"] },
          },
        ],
      }),
    );

    expect(res.operations).toEqual([
      { deliveryOptionHide: { deliveryOptionHandle: "opt-free" } },
      {
        deliveryOptionRename: {
          deliveryOptionHandle: "opt-standard",
          title: "Standard (5-7 Days - Alaska)",
        },
      },
    ]);
  });

  it("hides Express carrier options when destination is a P.O. Box and avoids duplicate ops", () => {
    const res = cartDeliveryOptionsTransformRun(
      makeDeliveryInput(
        {
          enabled: true,
          rules: [
            {
              id: "r1",
              enabled: true,
              action: "hide",
              matchMethodContains: "Express",
              conditions: { onlyWhenPoBox: true },
            },
            {
              id: "r2",
              enabled: true,
              action: "rename",
              matchMethodContains: "Express",
              renameTo: "Should Not Run Since Already Hidden",
              conditions: { onlyWhenPoBox: true },
            },
          ],
        },
        {
          deliveryGroups: [
            {
              deliveryAddress: {
                address1: "P.O. Box 88",
                zip: "10001",
                countryCode: "US",
              },
              deliveryOptions: [
                { handle: "opt-express", title: "FedEx Express" },
                { handle: "opt-usps", title: "USPS Priority" },
              ],
            },
          ],
        },
      ),
    );

    expect(res.operations).toEqual([
      { deliveryOptionHide: { deliveryOptionHandle: "opt-express" } },
    ]);
  });
});

import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <span className={styles.badge}>Native Checkout Functions</span>
        <h1 className={styles.heading}>OrderGuard: MOQ &amp; Cart Rules</h1>
        <p className={styles.text}>
          Enforce minimum order quantities, case-pack multiples, subtotal
          limits, P.O. Box blocking, and dynamic shipping rules directly in
          Shopify Checkout — zero theme edits required.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input
                className={styles.input}
                type="text"
                name="shop"
                placeholder="my-store.myshopify.com"
              />
              <span className={styles.hint}>
                e.g. my-shop-domain.myshopify.com
              </span>
            </label>
            <button className={styles.button} type="submit">
              Open in Shopify Admin
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>MOQ &amp; Case-Pack Multiples</strong>
            Require minimum or maximum order values, per-product MOQs, or
            case-pack multiples (6, 12, 24) summed across variants.
          </li>
          <li>
            <strong>P.O. Box &amp; ZIP Protection</strong>
            Block P.O. Boxes, APO/FPO/DPO addresses, and restricted postal
            prefixes before payment.
          </li>
          <li>
            <strong>Dynamic Shipping Rules</strong>
            Hide or rename checkout delivery options by subtotal, quantity,
            destination country, ZIP prefix, or P.O. Box.
          </li>
        </ul>
        <div className={styles.footer}>
          <a href="/privacy">Privacy Policy</a>
          <a href="mailto:lucas.amadei@gmail.com">Support: lucas.amadei@gmail.com</a>
        </div>
      </div>
    </div>
  );
}

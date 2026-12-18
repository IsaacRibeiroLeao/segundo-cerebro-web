export function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Missing configuration: " + name);
  return value;
}

export function developmentMode(): boolean {
  const value = requiredEnv("SC_BILLING_DEV_MODE");
  if (value !== "true" && value !== "false") throw new Error("Invalid billing environment");
  return value === "true";
}

export async function abacate<T>(path: string, input?: unknown): Promise<T> {
  const key = requiredEnv("ABACATEPAY_API_KEY");
  if (developmentMode() !== key.startsWith("abc_dev_")) throw new Error("Billing API key/environment mismatch");
  const response = await fetch("https://api.abacatepay.com/v2/" + path, {
    method: input === undefined ? "GET" : "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: input === undefined ? undefined : JSON.stringify(input),
    signal: AbortSignal.timeout(12000),
  });
  const envelope = await response.json();
  if (!response.ok || envelope.success !== true || envelope.data == null) {
    // Never log provider payloads, customer information or credentials.
    throw new Error("AbacatePay request failed: " + response.status);
  }
  return envelope.data as T;
}

export type Product = {id: string; name: string; price: number; cycle: string; currency: string; status: string; devMode: boolean; trialDays?: number | null};
export type Checkout = {id: string; externalId: string; url: string; amount: number; status: string; devMode: boolean; items: {id: string; quantity: number}[]};
export type Subscription = {id: string; checkoutId: string; customerId: string; status: string; devMode: boolean; amount: number; currentPeriodEnd?: string; trialEndsAt?: string; updatedAt: string};
export async function productFor(cycle: "MONTHLY" | "ANNUALLY"): Promise<Product> {
  const id = requiredEnv(cycle === "MONTHLY" ? "SC_ABACATE_MONTHLY_PRODUCT_ID" : "SC_ABACATE_ANNUAL_PRODUCT_ID");
  const product = await abacate<Product>("products/get?id=" + encodeURIComponent(id));
  if (product.id !== id || product.currency !== "BRL" || product.status !== "ACTIVE" ||
      product.devMode !== developmentMode() || product.cycle !== cycle ||
      !Number.isInteger(product.price) || product.price < 100 || (product.trialDays ?? 0) > 0) {
    throw new Error("Invalid product configuration");
  }
  return product;
}

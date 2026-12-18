import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { abacate, requiredEnv, developmentMode, productFor, type Checkout } from "../_shared/sc-abacate-api.ts";
import { checkoutExternalId, hasAccess, validProviderUrl } from "../_shared/sc-billing.ts";

Deno.serve(async (req) => {
  const origin = Deno.env.get("SC_BILLING_APP_ORIGIN");
  const cors = {"Access-Control-Allow-Origin": origin ?? "null", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin"};
  const json = (data: unknown, status = 200) => Response.json(data, {status, headers: cors});
  if (req.method === "OPTIONS") return new Response(null, {headers: cors});
  if (req.method !== "POST") return json({erro:"Method not allowed"}, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({erro:"Unauthorized"}, 401);
    const admin = createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {auth:{persistSession:false,autoRefreshToken:false}});
    const {data: {user}, error: authError} = await admin.auth.getUser(auth.slice(7));
    if (authError || !user) return json({erro:"Unauthorized"}, 401);
    const dev = developmentMode();
    const body = await req.json();
    const query = () => admin.from("sc_assinaturas").select("*").eq("user_id", user.id).eq("dev_mode", dev);
    if (body.action === "status") {
      const {data, error} = await query().order("created_at", {ascending:false}).limit(1).maybeSingle();
      if (error) throw error;
      const plans = await Promise.all((["MONTHLY","ANNUALLY"] as const)
        .filter(c => Deno.env.get(c === "MONTHLY" ? "SC_ABACATE_MONTHLY_PRODUCT_ID" : "SC_ABACATE_ANNUAL_PRODUCT_ID"))
        .map(async cycle => {const p = await productFor(cycle); return {cycle, amount:p.price, name:p.name};}));
      return json({status:data?.status ?? "FREE", active:data ? hasAccess(data) : false,
        accessUntil:data?.access_until ?? null, plans, devMode:dev, canManage:!!data?.provider_subscription_id});
    }
    if (body.action === "portal") {
      const {data, error} = await query().not("provider_subscription_id", "is", null).order("created_at", {ascending:false}).limit(1).maybeSingle();
      if (error) throw error;
      if (!data?.provider_customer_id || !data.checkout_id) return json({erro:"No subscription"}, 404);
      const portal = await abacate<{url:string}>("customer-portal/create", {customerId:data.provider_customer_id, checkoutId:data.checkout_id});
      return json({url:validProviderUrl(portal.url)});
    }
    if (body.action !== "checkout" || !["MONTHLY","ANNUALLY"].includes(body.cycle)) return json({erro:"Invalid action or cycle"}, 400);
    if (!origin || new URL(origin).origin !== origin || !origin.startsWith("https://")) throw new Error("Invalid app origin");
    const product = await productFor(body.cycle);
    const methods = (Deno.env.get("SC_ABACATE_METHODS") ?? "CARD").split(",").map(s=>s.trim());
    if (methods.length === 0 || methods.some(m=>m !== "CARD" && m !== "PIX")) throw new Error("Invalid payment methods");
    const {data: row, error: reserveError} = await admin.rpc("sc_reservar_assinatura", {
      p_user:user.id, p_dev:dev, p_product:product.id, p_cycle:product.cycle, p_amount:product.price,
    });
    if (reserveError || !row) throw reserveError ?? new Error("Reservation failed");
    if (row.status !== "PENDING") return json({erro:"An existing subscription must be managed first."}, 409);
    if (row.product_id !== product.id || row.amount !== product.price) return json({erro:"There is a pending checkout for a different plan."}, 409);
    let checkout: Checkout;
    if (row.checkout_id) {
      checkout = await abacate<Checkout>("subscriptions/checkouts/get?id=" + encodeURIComponent(row.checkout_id));
    } else {
      checkout = await abacate<Checkout>("subscriptions/create", {
        items:[{id:product.id,quantity:1}], methods, externalId:checkoutExternalId(row.id),
        returnUrl:origin+"/perfil", completionUrl:origin+"/perfil?billing=return",
      });
    }
    if (checkout.devMode !== dev || checkout.externalId !== checkoutExternalId(row.id) ||
        checkout.amount !== row.amount || checkout.items.length !== 1 || checkout.items[0].id !== product.id ||
        checkout.items[0].quantity !== 1) throw new Error("Provider checkout mismatch");
    if (row.checkout_id && checkout.id !== row.checkout_id) throw new Error("Checkout ID mismatch");
    if (["EXPIRED","CANCELLED","REFUNDED"].includes(checkout.status)) {
      const {error} = await admin.from("sc_assinaturas").update({status:"CLOSED"}).eq("id",row.id).eq("status","PENDING");
      if (error) throw error;
      return json({erro:"Checkout expired. Select your plan again."}, 409);
    }
    if (checkout.status !== "PENDING") return json({erro:"Payment is being confirmed."}, 409);
    const url = validProviderUrl(checkout.url);
    const {error} = await admin.from("sc_assinaturas").update({checkout_id:checkout.id, checkout_url:url})
      .eq("id",row.id).eq("status","PENDING");
    if (error) throw error;
    return json({url});
  } catch (error) {
    console.error("sc-billing request failed", error instanceof Error ? error.name : "database");
    return json({erro:"Billing temporarily unavailable."}, 503);
  }
});

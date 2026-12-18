import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { abacate, developmentMode, requiredEnv, type Subscription } from "../_shared/sc-abacate-api.ts";
import { verifyWebhook, parseExternalId, paidStatus, validDate } from "../_shared/sc-billing.ts";

Deno.serve(async req => {
  if (req.method !== "POST") return new Response("Method not allowed",{status:405});
  try {
    const raw = new Uint8Array(await req.arrayBuffer());
    const secret = req.headers.get("X-Webhook-Secret") ?? new URL(req.url).searchParams.get("webhookSecret") ?? "";
    if (!verifyWebhook(raw,secret,req.headers.get("X-Webhook-Signature") ?? "",requiredEnv("SC_ABACATE_WEBHOOK_SECRET"))) {
      return new Response("Unauthorized",{status:401});
    }
    const event = JSON.parse(new TextDecoder().decode(raw));
    const dev = developmentMode();
    if (event.apiVersion !== 2 || event.devMode !== dev || typeof event.id !== "string") return new Response("Invalid event",{status:400});
    // Only subscription events authorize access; checkout.completed also fires on renewals.
    const positive = ["subscription.completed","subscription.renewed"].includes(event.event);
    const cancelled = event.event === "subscription.cancelled";
    if (!positive && !cancelled) return Response.json({ok:true,ignored:true});
    const {subscription, checkout, customer, payment} = event.data ?? {};
    const id = parseExternalId(checkout?.externalId);
    if (!id) return Response.json({ok:true,ignored:true}); // other products in the same store
    const admin = createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {auth:{persistSession:false,autoRefreshToken:false}});
    const {data:row,error} = await admin.from("sc_assinaturas").select("*").eq("id",id).eq("dev_mode",dev).maybeSingle();
    if (error) throw error;
    if (!row) return Response.json({ok:true,ignored:true});
    if (!checkout.id || !subscription?.id || !customer?.id || checkout.amount !== row.amount ||
        checkout.items?.length !== 1 || checkout.items[0]?.id !== row.product_id ||
        checkout.items[0]?.quantity !== 1 || subscription.currency !== "BRL" ||
        subscription.amount !== row.amount || subscription.frequency !== row.cycle ||
        (row.checkout_id && row.checkout_id !== checkout.id)) throw new Error("Provider event mismatch");
    if (positive && (subscription.status !== "ACTIVE" || !paidStatus(payment?.status) || payment.paidAmount < row.amount ||
        typeof payment.paidAmount !== "number")) throw new Error("Payment not confirmed");
    if (cancelled && (subscription.status !== "CANCELLED" || !["NOW","NEXT_CYCLE"].includes(subscription.cancelPolicy))) throw new Error("Invalid cancellation");

    // Confirm provider-side subscription and take the paid period from the authoritative API.
    const remote = await abacate<Subscription>("subscriptions/get?id="+encodeURIComponent(subscription.id));
    if (remote.id !== subscription.id || remote.checkoutId !== checkout.id || remote.customerId !== customer.id ||
        remote.devMode !== dev || remote.amount !== row.amount) throw new Error("Provider subscription mismatch");
    // Cancellation is terminal. A late successful event cannot reactivate the subscription.
    if (positive && remote.status === "CANCELLED") return Response.json({ok:true,ignored:true});
    if (cancelled && remote.status !== "CANCELLED") throw new Error("Cancellation not yet confirmed");
    if (positive && remote.status !== "ACTIVE") throw new Error("Subscription not active");
    const accessUntil = positive || (subscription.cancelPolicy === "NEXT_CYCLE" && (row.access_until || paidStatus(payment?.status)))
      ? validDate(remote.currentPeriodEnd) : null;
    const {error:rpcError} = await admin.rpc("sc_aplicar_evento_assinatura", {
      p_id:id, p_event_id:event.id, p_event_type:event.event, p_dev:dev,
      p_checkout:checkout.id, p_subscription:subscription.id, p_customer:customer.id,
      p_updated_at:validDate(subscription.updatedAt), p_status:cancelled?"CANCELLED":"ACTIVE",
      p_access_until:accessUntil
    });
    if (rpcError) throw rpcError;
    return Response.json({ok:true});
  } catch (error) {
    // Non-2xx is intentional so the gateway can retry a transient error.
    console.error("sc-billing-webhook failed", error instanceof Error ? error.name : "database");
    return new Response("Processing failed",{status:503});
  }
});

# AbacatePay v2 — billing foundation (draft)

This branch is only the technical foundation. Do not merge/deploy until pricing, plan entitlements, payment methods and the test account have been approved. Existing users and the shared MJN Supabase project are untouched.

## Proposed flow
1. A signed-in user calls `sc-billing` with `{ action: "status" }`. The server fetches configured products from AbacatePay. The client never specifies an amount.
2. The user selects a plan and sends `{ action: "checkout", cycle: "MONTHLY" }`. The backend reserves a unique internal reference, creates/resumes the corresponding subscription checkout and returns the hosted URL. Never use email as ownership proof.
3. AbacatePay sends a v2 webhook. The webhook endpoint checks the secret and HMAC over the raw request, verifies the provider-side subscription, and atomically stores the event and new subscription state.
4. `access_until` derives from the confirmed paid cycle, not from the redirect. Cancellation now ends access immediately; cancellation at next cycle retains the paid period. Failed payments do not extend access, even if the provider still reports ACTIVE.
5. The portal action returns an authenticated user's corresponding customer portal URL for managing the subscription.

## Before staging
- The actual Supabase project is shared with MJN; make a test branch/project, never run unreviewed SQL in production.
- Use the Supabase CLI to create a timestamped migration and move the reviewed SQL from `schema-draft.sql` into it. Validate RLS and both RPCs with a test database and advisors. The CLI is unavailable in this workspace, so this is deliberately not a migration yet.
- Create products in AbacatePay test mode with `MONTHLY` and optionally `ANNUALLY` (BRL, no trial for this first implementation).
- Set these as **server-side secrets**, not NEXT_PUBLIC variables: ABACATEPAY_API_KEY, SC_ABACATE_WEBHOOK_SECRET (random 32+ chars), SC_BILLING_DEV_MODE=true, SC_BILLING_APP_ORIGIN (exact https origin), SC_ABACATE_MONTHLY_PRODUCT_ID, optionally SC_ABACATE_ANNUAL_PRODUCT_ID, SC_ABACATE_METHODS=CARD (or CARD,PIX after approval).
- Deploy sc-billing and sc-billing-webhook with gateway JWT verification disabled only for these functions; sc-billing validates the bearer token via Auth.getUser, and sc-billing-webhook authenticates provider deliveries itself. Confirm flags with `supabase functions deploy --help` before deploying.
- Create a v2 webhook at `https://<project>.supabase.co/functions/v1/sc-billing-webhook` with the same secret. Select subscription.completed, subscription.renewed, subscription.cancelled. For payment_failed, access expires naturally at the last confirmed paid period; notification handling is pending. No trial is accepted yet.
- Verify test checkout, renewal, invalid signature, replay, delayed events, environment separation, cross-user authorization, expiration, both cancellation policies and the customer portal. Verify the GET subscription response includes currentPeriodEnd in the live test account (documented but omitted in the example payload). If unavailable the function fails closed.
- Add a reconciliation job for lost webhook deliveries, check refund/dispute behavior, add an authorized flow for changing/abandoning a pending plan, and implement the profile billing UI and server-side enforcement in cerebro once the product rules are confirmed. Do not block the user's existing notes or Bible access merely because billing configuration is incomplete.
- Production uses separate products, secrets, webhooks, mode=false, and requires the provider to enable subscription payments. Pix Automático requires additional account approval. Never enable production before successful end-to-end testing.

## References
- https://docs.abacatepay.com/pages/cobrar/assinaturas
- https://docs.abacatepay.com/pages/subscriptions/create
- https://docs.abacatepay.com/pages/subscriptions/get
- https://docs.abacatepay.com/pages/webhooks/events/subscriptions
- https://docs.abacatepay.com/pages/notificacoes/seguranca
- https://docs.abacatepay.com/pages/customer-portal/create

## Local unit tests
Run `node --test supabase/billing/sc-billing.test.mjs` using Node 24+. These tests cover the pure helpers, not network calls or the SQL migration. A Deno typecheck and a staged integration test remain mandatory. The schema restricts deleting users who have billing rows; define a cancellation/data-retention workflow before enabling account deletion.

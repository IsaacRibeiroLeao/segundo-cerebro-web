# Invite tokens (PR 1)

Scope: invitation attribution, bonus tokens and aggregate metrics. No discount, checkout,
subscription constraint, billing reserve/sync/invoice, webhook or reviewLaunch code changes.
The existing daily billing endpoint runs an independent, read-only Mercado Pago reward
reconciliation. The current cerebro Edge Function and Android client use the existing
sc_billing_consume signature; no Edge deployment is required.

## Read-only migration history comparison (2026-12-28)

The baseline GitHub tree has 21 migrations; the shared database records 27. There are 10
exact version/name matches. The old November repository files consolidate/summarize
earlier database migrations; names/versions alone do not prove SQL equality.

| Repo | Production |
|---|---|
| 20261125_segundo_cerebro / 20261126_conexoes_e_contexto / 20261127_perfil / 20261128_fontes_da_reflexao | 20261125172204_segundo_cerebro_notas; 20261125172727_segundo_cerebro_reflexao; 20261125193733_segundo_cerebro_v2_conexoes_contexto; 20261125193944_segundo_cerebro_v2_processada_em; 20261126012805_sc_perfil; 20261126172524_sc_fontes_da_reflexao; 20261126174412_sc_leitura_e_rpcs_atomicas; 20261126183315_sc_grifos |
| 20261218_sc_billing_mercadopago | 20261218122708_sc_billing_mercadopago |
| 20261221173215_sc_mapa_posicoes | 20261221173242_sc_mapa_posicoes |
| 20261222163119_sc_monthly_launch | 20261222163718_sc_monthly_launch |
| 20261224133000_sc_daily_activity | 20261224143056_sc_daily_activity |
| 20261228114000_sc_daily_memory | 20261228114327_sc_daily_memory |
| 20261228150000_sc_admin_registrations | 20261228144918_sc_admin_registrations |
| 20261228153000_sc_reminder_48_hours | 20261228145341_sc_reminder_48_hours |
| absent | 20261223123521_sc_email_reminders |
| absent (different app) | 20261216141550_portfolio_content_and_moderation |

Read-only verification also confirmed the live columns and the original sc_billing_consume
signature/quotas. No history repair, schema writes, old migration edits, rename or reapply.
Do not run a blind global migration push against this shared project. After approval, apply
only the reviewed new migration using the authorized process; reconcile historical drift
separately.

## Design

* The three data tables are private codes, referrals (including pending clicks and the
  first three distinct note UUIDs), and token ledger. A fourth one-row settings table is
  needed for the DB-side kill switch and dedicated server key digest. No separate events,
  outbox or allocation table: lot-specific debit entries record allocations directly.
* The first valid click is held in a 30-day opaque HttpOnly cookie. Email signup is
  mediated by the server only when there is a pending invite; it binds the actual provider
  signup user before email confirmation. The ordinary confirmation link is unchanged and
  can be opened on another device. Google uses a server-generated PKCE verifier, a
  short-lived HttpOnly cookie and the existing Google callback. The server exchanges the
  code, not a user-supplied UUID. Existing accounts, including shared-project accounts,
  predating the attempt are rejected; Google also requires a single newly created Google
  identity and session. No global Auth trigger or user-editable user metadata is used.
* No token is granted until recorded activity on an enrolled confirmed account or the first
  approved payment is mature. Notes use actual inserts, including offline inserts, not
  client timestamps; reinserted UUIDs and updates do not count twice. Both sides get 10,
  except that the inviter is capped at ten **distinct rewarded referrals** per qualification
  month (America/Fortaleza). A paid reward does not depend on notes; the same qualified
  invite may earn both. Removing an invitee cannot recycle a used reward slot.
* Paid rewards are reconciled in the existing daily job with provider GET only. First
  approval date, amount, currency and refund status are verified. The bonus is awarded
  at/after eight days, once per referral. A first-payment refund before release disqualifies
  it; after release, remaining credits from that lot are revoked (no retroactive charge).
  A disputed/ambiguous provider response delays the bonus.
* Existing monthly quotas, Pro access and voice/advanced rules remain unchanged. Only
  question/analysis can use tokens, only above quota. The RPC retains its original
  three-argument signature; it serializes each user's quota and ledger spend before
  making a decision. Each credit has a 90-day expiration; earliest expiry is spent
  first. Allocation/event IDs and unique grant keys are enforced in SQL. Direct writes by
  public/authenticated roles are denied; all tables have RLS.
* Admin obtains totals only after its current verified AAL2 guard. Web and database
  flags default off; turning acquisition off preserves already-earned spendable credit.
  No real discounts or email promises are shown.

## Before activating (not part of this PR)

1. Review the migration and isolated tests; set up a separate test project and test Google
   and confirmation flows with test accounts. Verify the provider's shared Auth behavior,
   refunds and cron on test data. Do not use the production-linked Vercel preview to create
   test accounts or notes.
2. Review dependencies and security; activate only after approval. Provision a dedicated
   64-character random hex key in the server environment and only its SHA-256 digest in
   the private settings row, never in repository/client/logs.
3. With both flags off apply only the new migration; deploy the approved web revision.
   Once the isolated environment has passed, enable the DB row and server
   SC_INVITES_ENABLED together. No Edge publish is needed for this migration.
4. If disabled after activation, new acquisition and reward processing pause; earned
   balances remain spendable. Re-enable to resume processing. Do not drop ledger data
   or revert the quota function if credits have been issued.

## Open risks / limitations

* Auth is shared. Prior identities and attempts are checked, but an account created by a
  different app concurrently during this exact Google attempt and with no prior session
  left cannot be proven app-specific without a dedicated Auth tenant or additional trusted
  identity-origin infrastructure. Confirm with isolated OAuth testing; treat ambiguous
  attribution as a reason to withhold activation.
* The daily job uses existing synchronized invoice rows. A missed or delayed billing
  notification can delay the reward; a late earlier approved payment invalidates an
  inconsistent prior award without a second grant. Provider failures and disputes delay
  settlement. At current scale a batch of 10 referrals/day is adequate; monitor latency,
  outstanding jobs and reconcile refund disputes before expanding.
* A simultaneous signup by the same browser in multiple tabs can supersede a pending attempt.
  If Auth creation succeeds but database binding fails twice, the account remains usable and
  support must reconcile; no unsafe post-login attachment. The signed-off behavior is to
  favor correctness over potentially misattributed credit.
* There is no app-wide Auth signup origin proof, CAPTCHA change, or new abuse service.
  Invalid/expired clicks are harmless; monitor pending clicks and suspicious activity.
  Reward cap is by qualification month; actual issuance may be delayed by the daily job.
* The tests use an isolated PostgreSQL 17.12 instance with a minimal fixture of existing
  Supabase tables/roles. No real Auth confirmation, real OAuth, Android APK, Mercado Pago
  payment/refund, production migration, deployment or security advisor run is performed.
  Embedded Postgres is a pinned development-only test dependency, not a runtime service.

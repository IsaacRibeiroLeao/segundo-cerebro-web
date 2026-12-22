# Second Brain — Architecture and security

Keep product behavior and the interface simple. Split code by responsibility; a
route coordinates rather than reimplementing infrastructure or UI.

| Layer | Responsibility |
| --- | --- |
| `app/(app)` | Screen orchestration; compose components and call domain hooks |
| `components/auth`, `components/admin`, `components/notes` | Reusable UI by feature; no server secrets |
| `lib/client`, `lib/dados.ts`, `lib/perfil.ts` | Account-scoped data access, deduplicated loading, local data lifecycle |
| `lib/mapa.ts`, `lib/grafo.ts`, `lib/types.ts` | Pure domain and graph logic |
| `app/api`, `lib/server` | Validate requests, verified caller identity, non-cacheable responses, signature verification |
| `lib/billing-server.ts` | Payment provider adapter; database reservations and idempotency |
| `supabase/functions/cerebro` | Authenticated AI/Bible orchestration, bounded input/audio, Gemini adapter |
| `supabase/migrations` | Database policies, authorization, transactions and schema changes |

## Security invariants

- Trust neither the UI nor a decoded JWT alone. Server APIs and the Edge function
  verify the caller and check a live database session. Ownership checks and consent
  are enforced in the database; admin functions additionally enforce MFA (AAL2).
- The anonymous role has no direct Second Brain table access. Only explicitly
  designated public RPCs (metric ingestion and authenticated billing backend
  calls with their own server secret) are callable by anonymous clients.
- Payment amounts, cycle, customer, and state must be verified against provider
  records and server-owned reservations; retries must remain idempotent.
- Never log tokens, private notes, raw payment/provider payloads, or AI prompts.
  Keep provider tokens and service credentials in server environment variables.
- Local drafts, conversations and Bible reading position are scoped to the current
  account; old ownerless keys are deliberately not imported. Private API responses
  are never cached and the service worker caches only public static assets.
- Keep AI input bounded; validate before charging the quota. Long notes/history
  are excerpted for context, not modified in the database.
- The Supabase project is shared: change only Second Brain objects. Do not change
  project-wide authentication, unrelated schemas, or other app permissions without
  coordinating with their owners.

## Development and rollout

1. Use small pure functions where possible; keep UI feature-specific, reuse shared
   infrastructure instead of copying it.
2. Run `npm ci --legacy-peer-deps`, `npm run lint`, `npm run typecheck`,
   `npm test`, and `npm run build` with non-production placeholder public env vars
   when testing locally. Never use production service keys in tests.
3. Validate database migrations before rollout; apply additive compatible database
   changes before dependent Edge functions and the web deployment. Never edit
   applied migration files. Track deployed Edge source in this repository.
4. Check production deployment status, unauthorized responses and relevant logs.
   Verify signed-in workflows using a dedicated test account, not customer data.
5. Restrict GitHub Actions permissions. Keep dependencies locked and audit
   dependencies and security advisors regularly. Review CSP tightening separately:
   the current policy prevents framing and unsafe base/object/form destinations
   but is not a nonce-based script policy.

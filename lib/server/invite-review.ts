import "server-only";
import { inviteBackend, inviteEnabled } from "./invites";
import { firstInvitePayment, type InvitePayment, type InvitePaymentRow } from "@/lib/invite-payment";

type Job = { referral: string; payments: InvitePaymentRow[] };

async function readPayment(id: string): Promise<InvitePayment> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new Error("Payment review unavailable");
  // This module has no POST, PUT, checkout or cancellation path.
  const response = await fetch("https://api.mercadopago.com/v1/payments/" + id, {
    headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Payment review unavailable");
  return response.json();
}

export async function reviewInvites() {
  if (!inviteEnabled()) return { enabled: false };
  const jobs = await inviteBackend<Job[]>("payment_jobs");
  let checked = 0, failed = 0;
  // Small, bounded batches; separate from launch pricing and its reconciliation.
  for (let i = 0; i < jobs.length; i += 4) {
    await Promise.all(jobs.slice(i,i+4).map(async job => {
      try {
        // Do not trust a notification, debit date, or last_updated timestamp.
        const payments: InvitePayment[] = [];
        for (let offset = 0; offset < job.payments.length; offset += 4)
          payments.push(...await Promise.all(job.payments.slice(offset,offset+4).map(p => readPayment(p.id))));
        const decision = firstInvitePayment(job.payments,payments);
        await inviteBackend("settle_payment", { referral: job.referral, ...decision });
        checked++;
      } catch { failed++; }
    }));
  }
  const notes = await inviteBackend<number>("release_notes");
  if (failed) throw new Error("Invite reconciliation incomplete");
  return { enabled: true, notes, checked };
}

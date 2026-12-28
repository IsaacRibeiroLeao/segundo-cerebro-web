// Read-only reconciliation of the actual first approved charge, including
// refunds. An incomplete provider response fails closed rather than moving
// on to a later charge or treating an unknown state as a refund.
export type InvitePaymentRow = { id: string; cents: number };
export type InvitePayment = {
  id: string | number;
  status: string;
  currency_id: string;
  transaction_amount: number;
  transaction_amount_refunded?: number;
  date_approved?: string | null;
};
export type InvitePaymentDecision = { payment_id: string; approved_at: string; valid: boolean };

export function firstInvitePayment(rows: InvitePaymentRow[], payments: InvitePayment[]): InvitePaymentDecision | null {
  if (rows.length !== payments.length) throw new Error("Incomplete payment history");
  const decisions: InvitePaymentDecision[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], p = payments[i];
    if (String(p.id) !== row.id || p.currency_id !== "BRL" || ![990,1490,14900].includes(row.cents)
      || p.transaction_amount !== row.cents / 100) throw new Error("Payment mismatch");
    const refunded = p.transaction_amount_refunded ?? 0;
    if (!Number.isFinite(refunded) || refunded < 0) throw new Error("Invalid refund amount");
    if (!p.date_approved) {
      if (["approved","refunded","charged_back","in_mediation"].includes(p.status) || refunded > 0) throw new Error("Approval date unavailable");
      continue;
    }
    const time = Date.parse(p.date_approved);
    if (!Number.isFinite(time)) throw new Error("Invalid approval date");
    if (!["approved","refunded","charged_back","cancelled","in_mediation"].includes(p.status) && refunded === 0)
      throw new Error("Payment status requires reconciliation");
    // A dispute not yet resolved is not automatically a permanent reversal.
    if (p.status === "in_mediation" && refunded === 0) throw new Error("Payment in mediation");
    decisions.push({ payment_id: row.id, approved_at: new Date(time).toISOString(), valid: p.status === "approved" && refunded === 0 });
  }
  return decisions.sort((a,b) => a.approved_at.localeCompare(b.approved_at) || a.payment_id.localeCompare(b.payment_id))[0] ?? null;
}

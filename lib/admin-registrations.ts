export type RegistrationPage = {
  total: number;
  rows: {
    name: string | null;
    email: string | null;
    registered_at: string;
    notes: number;
    pro: boolean;
  }[];
};

export function validRegistrationQuery(input: Record<string, unknown>) {
  const { search, page, days } = input;
  return typeof search === "string" && search.length <= 254 && !search.includes("\0") &&
    typeof page === "number" && Number.isInteger(page) && page >= 1 && page <= 50000 &&
    typeof days === "number" && [0, 7, 30, 90].includes(days);
}

export function isRegistrationPage(value: unknown): value is RegistrationPage {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2) return false;
  const { total, rows } = value as RegistrationPage;
  return Number.isSafeInteger(total) && total >= 0 && Array.isArray(rows) && rows.length <= Math.min(total, 20) &&
    rows.every(row => row && Object.keys(row).length === 5 &&
      (row.name === null || typeof row.name === "string") &&
      (row.email === null || typeof row.email === "string") &&
      typeof row.registered_at === "string" && Number.isFinite(Date.parse(row.registered_at)) &&
      Number.isSafeInteger(row.notes) && row.notes >= 0 && typeof row.pro === "boolean");
}

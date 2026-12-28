// One navigation only. Keep private writing out of URLs and browser storage.
let pending: { account: string; text: string; expires: number } | undefined;

export function prepareMemoryDraft(account: string, text: string) {
  pending = { account, text, expires: Date.now() + 60000 };
}

export function takeMemoryDraft(account: string) {
  const draft = pending;
  pending = undefined;
  return draft && draft.account === account && draft.expires > Date.now() ? draft.text : "";
}

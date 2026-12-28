export const inviteOAuthMarker = "sc_invite_google";
export function inviteOAuthCallback() {
  try { return typeof window !== "undefined" && window.sessionStorage.getItem(inviteOAuthMarker) === "1"; }
  catch { return false; }
}

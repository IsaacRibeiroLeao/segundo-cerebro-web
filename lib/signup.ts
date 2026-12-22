import { senhaValida } from "./senha";

export type SignupIssue = "email" | "password" | null;

// The input's native validity state handles email syntax without inventing
// a restrictive email regex. Password rules stay identical to the backend.
export function signupIssue(emailValid: boolean, password: string): SignupIssue {
  if (!emailValid) return "email";
  if (!senhaValida(password)) return "password";
  return null;
}

export function signupErrorMessage(code: string | undefined): string {
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit")
    return "Too many attempts. Please wait a moment and try again.";
  if (code === "weak_password") return "Please meet all password requirements.";
  // Don't reveal whether an email belongs to another account.
  return "Could not create your account. If you already have one, try signing in.";
}

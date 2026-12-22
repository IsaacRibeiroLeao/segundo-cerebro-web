import { backend, respondError } from "@/lib/billing-server";
import { privateJson } from "@/lib/server/http";

export async function GET() {
  try {
    const offer = await backend<{available:boolean}>("offer", {});
    return privateJson({available: offer.available === true});
  } catch (e) { return respondError(e); }
}

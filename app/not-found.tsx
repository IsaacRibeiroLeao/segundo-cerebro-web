import Link from "next/link";
import { Mark } from "@/components/Mark";

export default function NotFound() {
  return (
    <main className="auth">
      <div className="landscape">
        <div className="brand"><Mark />Second Brain</div>
        <p>404</p>
      </div>
      <div className="mx-auto max-w-sm p-7">
        <h1>Page not found</h1>
        <p className="text-muted">This link may be out of date.</p>
        <Link href="/" className="btn-accent mt-6 inline-block rounded-xl px-5 py-3">Back to Today</Link>
      </div>
    </main>
  );
}

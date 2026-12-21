import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Google | Second Brain",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function GoogleAuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}

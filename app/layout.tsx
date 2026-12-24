import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./refinements.css";
import "./experience.css";
import "./auth-transition.css";
import { LanguageProvider } from "@/components/Language";
import { RegistrarSW } from "@/components/RegistrarSW";

const inter = localFont({
  src: "./fonts/inter.woff2",
  weight: "100 900",
  variable: "--font-inter",
});
const newsreader = localFont({
  src: "./fonts/newsreader.woff2",
  weight: "200 800",
  variable: "--font-newsreader",
});

export const metadata: Metadata = {
  title: "Second Brain",
  description: "Your Bible study notes, connected.",
  metadataBase: new URL("https://segundo-cerebro-web-psi.vercel.app"),
  twitter: { card: "summary_large_image" },
  appleWebApp: {
    capable: true,
    title: "Second Brain",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafbf9" },
    { media: "(prefers-color-scheme: dark)", color: "#141c19" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${newsreader.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Save the one-shot browser prompt even when it fires before hydration. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
          window.addEventListener('beforeinstallprompt', function(event) {
            if (matchMedia('(width < 768px)').matches) {
              event.preventDefault();
              window.scInstall = event;
            }
          });
          window.addEventListener('appinstalled', function() {
            window.scInstalled = true;
            delete window.scInstall;
          });
        `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('sc_tema');if(t)document.documentElement.dataset.theme=t==='claro'?'light':'dark'}catch(e){}",
          }}
        />
      </head>
      <body className="min-h-full">
        <LanguageProvider>{children}</LanguageProvider>
        <RegistrarSW />
      </body>
    </html>
  );
}

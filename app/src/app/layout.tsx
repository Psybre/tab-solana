import "@solana/wallet-adapter-react-ui/styles.css";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { PreferencesProvider } from "@/components/preferences-provider";
import { WalletProviders } from "@/components/wallet-providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "TAB", template: "%s · TAB" },
  description: "Custody-free payments for events. We start with festivals.",
};

export const viewport: Viewport = {
  // Needed for the safe-area insets on phones with a home indicator.
  viewportFit: "cover",
  themeColor: "#050508",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="relative flex min-h-full flex-col overflow-x-clip bg-background text-foreground">
        {/* Diagonal Solana Aurora backdrop + subtle anti-banding grain */}
        <div
          aria-hidden="true"
          className="aurora-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div className="aurora-ribbon absolute top-1/4 -left-1/4 h-[460px] w-[150vw] -rotate-[24deg] opacity-65" />
          <div className="aurora-blob-bottom absolute -bottom-40 -left-32 h-[540px] w-[540px] rounded-full blur-[130px]" />
          <div className="aurora-blob-top absolute -top-40 -right-28 h-[560px] w-[560px] rounded-full blur-[130px]" />
          <div className="aurora-grain absolute inset-0" />
        </div>

        <PreferencesProvider>
          <WalletProviders>
            <AppHeader />
            <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:pt-8">
              {children}
            </main>
            <BottomNav />
          </WalletProviders>
        </PreferencesProvider>
      </body>
    </html>
  );
}

import "@solana/wallet-adapter-react-ui/styles.css";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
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
  themeColor: "#06060a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="relative flex min-h-full flex-col overflow-x-clip bg-background text-foreground">
        {/* Ambient Solana Aurora backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div className="absolute -top-32 -left-24 h-[420px] w-[420px] rounded-full bg-[#9945FF]/20 blur-[130px]" />
          <div className="absolute top-1/4 right-[-120px] h-[380px] w-[380px] rounded-full bg-[#03E1FF]/12 blur-[130px]" />
          <div className="absolute -bottom-32 left-1/3 h-[420px] w-[420px] rounded-full bg-[#14F195]/14 blur-[140px]" />
        </div>

        <WalletProviders>
          <AppHeader />
          <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pt-6 pb-28">
            {children}
          </main>
          <BottomNav />
        </WalletProviders>
      </body>
    </html>
  );
}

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
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <WalletProviders>
          <AppHeader />
          <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
            {children}
          </main>
          <BottomNav />
        </WalletProviders>
      </body>
    </html>
  );
}

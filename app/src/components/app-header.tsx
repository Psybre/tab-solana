import { ConnectWalletButton } from "./connect-wallet-button";
import { FlagLink } from "./flag-link";
import { OfflineBadge } from "./offline-badge";
import { SettingsSheet } from "./settings-sheet";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#06060a]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <FlagLink
          href="/"
          className="group flex items-center gap-2.5 py-0.5 text-lg font-semibold tracking-tight text-white"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] shadow-inner"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="tab-solana-mark"
                  x1="2"
                  y1="3"
                  x2="18"
                  y2="17"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#9945FF" />
                  <stop offset="0.5" stopColor="#03E1FF" />
                  <stop offset="1" stopColor="#14F195" />
                </linearGradient>
              </defs>
              <path
                d="M4.5 5.5H16L14 8H2.5L4.5 5.5ZM2.5 10H14L16 12.5H4.5L2.5 10ZM4.5 14.5H16L14 17H2.5L4.5 14.5Z"
                fill="url(#tab-solana-mark)"
              />
            </svg>
          </span>
          <span className="tracking-tight">TAB</span>
          <span className="hidden rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#14F195] sm:inline-flex">
            Devnet
          </span>
        </FlagLink>
        <div className="flex items-center gap-2">
          <SettingsSheet />
          <ConnectWalletButton />
        </div>
      </div>
      <OfflineBadge />
    </header>
  );
}

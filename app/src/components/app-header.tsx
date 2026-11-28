import { ConnectWalletButton } from "./connect-wallet-button";
import { FlagLink } from "./flag-link";
import { OfflineBadge } from "./offline-badge";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-foreground/10 bg-background">
      <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-2">
        <FlagLink href="/" className="py-3 text-xl font-bold tracking-tight">
          TAB
        </FlagLink>
        <ConnectWalletButton />
      </div>
      <OfflineBadge />
    </header>
  );
}

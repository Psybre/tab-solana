"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import { useMemo } from "react";
import { PROGRAM_ID } from "./config";
import { isOfflineNow } from "./connectivity";
import type { AccountReader } from "./program/account-reader";
import { createTabProgram } from "./program/tab-program";

/**
 * The program client plus a cached account reader. Browser only: use it in
 * components that render after a wallet connects.
 */
export function useTabProgram() {
  const { connection } = useConnection();
  return useMemo(() => {
    const program = createTabProgram(connection, PROGRAM_ID);
    const reader: AccountReader = {
      connection,
      store: window.localStorage,
      isOffline: isOfflineNow,
      programId: PROGRAM_ID,
    };
    return { program, reader };
  }, [connection]);
}

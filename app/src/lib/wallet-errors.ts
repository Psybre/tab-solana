/** The "user rejected" code of EIP-1193, which Phantom uses too. */
const USER_REJECTED_CODE = 4001;
const REJECTION_MESSAGE =
  /user (rejected|declined|denied|cancell?ed)|rejected the request/i;

/** Whether the person said no, as opposed to something going wrong. */
export function isWalletRejection(error: unknown): boolean {
  const { message = "", error: cause } = error as {
    message?: string;
    error?: { code?: number };
  };
  return cause?.code === USER_REJECTED_CODE || REJECTION_MESSAGE.test(message);
}

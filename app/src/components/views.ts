/** The three views of the app, in navigation order. */
export const VIEWS = [
  {
    href: "/attendee",
    label: "Attendee",
    description: "Deposit once, then pay at stalls with a QR code.",
  },
  {
    href: "/stall",
    label: "Stall",
    description: "Take payments, even with no signal.",
  },
  {
    href: "/dashboard",
    label: "Dashboard",
    description: "Sales, fees and balances for the event.",
  },
] as const;

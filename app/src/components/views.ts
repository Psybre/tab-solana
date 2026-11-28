/** The three views of the app, declared in navigation order. */
export const VIEWS = {
  attendee: {
    href: "/attendee",
    title: "Attendee",
    description: "Deposit once, then pay at stalls with a QR code.",
  },
  stall: {
    href: "/stall",
    title: "Stall",
    description: "Take payments, even with no signal.",
  },
  dashboard: {
    href: "/dashboard",
    title: "Dashboard",
    description: "Sales, fees and balances for the event.",
  },
} as const;

export const VIEW_LIST = Object.values(VIEWS);

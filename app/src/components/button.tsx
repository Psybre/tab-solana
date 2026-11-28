import type { ComponentProps } from "react";

const VARIANTS = {
  primary: "solana-cta border border-white/15 font-semibold",
  secondary:
    "border border-white/14 bg-white/[0.05] text-white/90 backdrop-blur-md hover:border-[#9945FF]/60 hover:bg-white/[0.09]",
} as const;

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
};

/** Touch-sized button. It does not submit forms unless `type="submit"`. */
export function Button({
  variant = "primary",
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`min-h-13 cursor-pointer rounded-2xl px-4 text-sm font-medium transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
    />
  );
}

import type { ComponentProps } from "react";

const VARIANTS = {
  primary: "bg-foreground text-background",
  secondary: "border border-foreground/25",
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
      className={`min-h-12 rounded px-4 font-medium disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
    />
  );
}

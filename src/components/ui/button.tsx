import type { ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

type Variant = "primary" | "quiet" | "link" | "danger";
type Size = "sm" | "md";

const variants: Record<Variant, string> = {
  primary: "border border-primary bg-primary text-white hover:bg-primary-hover hover:shadow-[0_3px_9px_#36213e12]",
  quiet: "border border-line-strong bg-surface text-ink-2 hover:border-[#bca9c9] hover:bg-lilac-2",
  link: "px-0 text-link hover:underline underline-offset-4",
  danger: "border border-red-ink bg-red-ink text-white hover:bg-[#8a2a3b]",
};

const sizes: Record<Size, string> = {
  sm: "min-h-[34px] px-3 text-[13px]",
  md: "min-h-[42px] px-4 text-sm",
};

export function buttonStyles({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap no-underline transition-[background,box-shadow,border-color] disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0",
    variants[variant],
    variant !== "link" && sizes[size],
    className,
  );
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles({ variant, size, className })} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonStyles({ variant, size, className })} {...props} />;
}

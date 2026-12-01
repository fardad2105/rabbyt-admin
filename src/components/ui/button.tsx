import type { ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

type Variant = "primary" | "quiet" | "link" | "danger";
type Size = "sm" | "md";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white shadow-primary hover:bg-primary-hover",
  quiet: "border border-line-strong bg-surface text-primary hover:border-primary hover:bg-lilac",
  link: "px-0 text-link hover:underline underline-offset-4",
  danger: "bg-coral text-white shadow-[0_12px_24px_-10px_rgb(240_80_110/0.7)] hover:bg-red-ink",
};

const sizes: Record<Size, string> = {
  sm: "min-h-[34px] px-4 text-[13px]",
  md: "min-h-[44px] px-5 text-sm",
};

export function buttonStyles({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap no-underline transition-[background,box-shadow,border-color] disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0",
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

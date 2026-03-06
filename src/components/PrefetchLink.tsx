"use client";

import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/cn";

type Props = LinkProps & {
  className?: string;
  children: React.ReactNode;
  href: string;
};

export function PrefetchLink({ href, className, children, ...rest }: Props) {
  const router = useRouter();

  return (
    <Link
      href={href}
      className={cn(className)}
      onMouseEnter={() => router.prefetch(href)}
      {...rest}
    >
      {children}
    </Link>
  );
}

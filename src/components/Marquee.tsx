import { cn } from "@/lib/cn";

export function Marquee({ className }: { className?: string }) {
  const items = Array.from({ length: 18 }, () => "GO KNIGHTS! ✨");

  return (
    <div className={cn("w-full overflow-hidden border-t border-border bg-background", className)}>
      <div className="relative flex gap-8 py-2">
        <div className="marquee flex min-w-full shrink-0 items-center justify-around gap-8 whitespace-nowrap text-xs font-semibold tracking-[0.28em] text-foreground/80">
          {items.map((t, i) => (
            <span key={`a-${i}`}>{t}</span>
          ))}
        </div>
        <div
          aria-hidden
          className="marquee flex min-w-full shrink-0 items-center justify-around gap-8 whitespace-nowrap text-xs font-semibold tracking-[0.28em] text-foreground/80"
        >
          {items.map((t, i) => (
            <span key={`b-${i}`}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

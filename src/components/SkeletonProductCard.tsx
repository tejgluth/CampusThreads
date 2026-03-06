import { cn } from "@/lib/cn";

export function SkeletonProductCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card shadow-sm",
        className,
      )}
    >
      <div className="aspect-square w-full animate-pulse bg-black/5" />
      <div className="space-y-2 px-4 py-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-black/5" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-black/5" />
      </div>
    </div>
  );
}

import { cn } from "@/lib/utils";

/** The F-15 wordmark. Latin text, so it keeps left-to-right order inside the RTL page. */
export function Logo({ className }: { className?: string }) {
  return (
    <span dir="ltr" className={cn("font-display leading-none tracking-wide", className)}>
      F-15
    </span>
  );
}

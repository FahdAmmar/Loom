import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  /** Use "h1" when the empty state is the whole page, so the page still has a main heading. */
  as?: "h1" | "h2";
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  as: Heading = "h2",
}: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
        {icon}
      </div>
      <Heading className="text-foreground text-lg font-semibold">{title}</Heading>
      <p className="text-muted-foreground max-w-sm text-sm">{description}</p>
      {action}
    </div>
  );
}

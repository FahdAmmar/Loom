import type { ReactNode } from "react";

interface HomeSectionProps {
  id: string;
  title: string;
  /** Optional link or button shown at the end of the heading row. */
  action?: ReactNode;
  children: ReactNode;
}

export function HomeSection({ id, title, action, children }: HomeSectionProps) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="text-text-faint text-xs font-medium tracking-wide uppercase">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

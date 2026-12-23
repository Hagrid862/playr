import type { ReactNode } from 'react';

interface HomeStatePanelProps {
  icon: ReactNode;
  title: string;
  description: string;
  /** Set to "alert" when the panel reports a failure. */
  role?: 'alert';
  children: ReactNode;
}

/** Full-width message with one next step: no library, nothing imported, or a failed load. */
export function HomeStatePanel({ icon, title, description, role, children }: HomeStatePanelProps) {
  return (
    <section
      role={role}
      className="mx-4 flex flex-col items-center gap-4 rounded-xl border border-border/50 bg-muted/30 px-4 py-10 text-center"
    >
      <div aria-hidden className="rounded-full bg-muted/50 p-4 ring-1 ring-foreground/5">
        {icon}
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="heading-section text-foreground">{title}</h2>
        <p className="max-w-md text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

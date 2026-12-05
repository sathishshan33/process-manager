import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function SectionCard({
  title,
  description,
  children,
  className,
  actions,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <section className={cn('rounded-lg border border-line bg-panel/60', className)}>
      <div className="flex items-start justify-between gap-4 border-b border-line/70 px-4 py-3.5">
        <div>
          <h3 className="text-[12.5px] font-medium text-ink">{title}</h3>
          {description ? (
            <p className="mt-0.5 max-w-xl text-[10.5px] leading-[1.65] text-subtle">{description}</p>
          ) : null}
        </div>
        {actions}
      </div>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

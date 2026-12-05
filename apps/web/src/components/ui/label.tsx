import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { cn } from '@/lib/utils';

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & {
    hint?: string;
    required?: boolean;
  }
>(({ className, hint, required, children, ...props }, ref) => (
  <div className="flex items-baseline justify-between gap-2">
    <LabelPrimitive.Root
      ref={ref}
      className={cn(
        'text-[11px] font-medium uppercase tracking-[0.08em] text-muted',
        className,
      )}
      {...props}
    >
      {children}
      {required ? <span className="ml-1 text-accent/80">*</span> : null}
    </LabelPrimitive.Root>
    {hint ? <span className="text-[10px] text-subtle">{hint}</span> : null}
  </div>
));
Label.displayName = 'Label';

export { Label };

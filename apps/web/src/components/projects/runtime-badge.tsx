import type { RuntimeType } from '@process-manager/shared';
import { RUNTIME_META, cn } from '@/lib/utils';

const RUNTIME_GLYPHS: Record<RuntimeType, string> = {
  node: 'JS',
  python: 'PY',
  bun: 'BN',
  other: '//',
};

export function RuntimeBadge({
  runtime,
  className,
}: {
  runtime: RuntimeType;
  className?: string;
}) {
  const meta = RUNTIME_META[runtime];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[5px] border px-1.5 py-0.5 font-mono text-[9.5px] font-medium',
        meta.className,
        className,
      )}
    >
      <span className="opacity-70">{RUNTIME_GLYPHS[runtime]}</span>
      {meta.label}
    </span>
  );
}

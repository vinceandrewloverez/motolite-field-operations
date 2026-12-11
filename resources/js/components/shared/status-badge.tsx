import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusTone =
    | 'success'
    | 'warning'
    | 'danger'
    | 'info'
    | 'neutral';

const toneStyles: Record<StatusTone, string> = {
    success:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400',

    warning:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-400',

    danger:
        'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-400',

    info:
        'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-400',

    neutral:
        'border-border bg-muted text-muted-foreground',
};

const statusTones: Record<string, StatusTone> = {
    active: 'success',
    completed: 'success',
    approved: 'success',
    verified: 'success',
    available: 'success',
    accepted: 'success',
    released: 'success',
    confirmed: 'success',

    pending: 'warning',
    pending_approval: 'warning',
    for_review: 'warning',
    low_stock: 'warning',
    on_hold: 'warning',
    partially_available: 'warning',

    rejected: 'danger',
    cancelled: 'danger',
    failed: 'danger',
    overdue: 'danger',
    out_of_stock: 'danger',
    unavailable: 'danger',

    in_progress: 'info',
    ongoing: 'info',
    submitted: 'info',
    deployed: 'info',
    allocated: 'info',
    under_review: 'info',

    draft: 'neutral',
    inactive: 'neutral',
    archived: 'neutral',
    not_started: 'neutral',
};

type StatusBadgeProps = {
    status: string;
    label?: string;
    tone?: StatusTone;
    dot?: boolean;
    className?: string;
};

export function StatusBadge({
    status,
    label,
    tone,
    dot = true,
    className,
}: StatusBadgeProps) {
    const normalized = status
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_');

    const resolvedTone =
        tone ?? statusTones[normalized] ?? 'neutral';

    const displayLabel =
        label ??
        normalized
            .split('_')
            .filter(Boolean)
            .map(
                (word) =>
                    word.charAt(0).toUpperCase() +
                    word.slice(1),
            )
            .join(' ');

    return (
        <Badge
            variant="outline"
            className={cn(
                'gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
                toneStyles[resolvedTone],
                className,
            )}
        >
            {dot && (
                <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-current"
                />
            )}

            {displayLabel}
        </Badge>
    );
}
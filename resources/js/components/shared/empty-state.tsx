import type { ReactNode } from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type EmptyStateProps = {
    title?: string;
    description?: string;
    icon?: LucideIcon;
    action?: ReactNode;
    compact?: boolean;
    className?: string;
};

export function EmptyState({
    title = 'No records found',
    description,
    icon: Icon = Inbox,
    action,
    compact = false,
    className,
}: EmptyStateProps) {
    return (
        <div
            className={cn(
                'flex flex-col items-center justify-center text-center',
                compact ? 'gap-2 px-4 py-8' : 'gap-3 px-6 py-12',
                className,
            )}
        >
            <div
                className={cn(
                    'flex items-center justify-center rounded-full bg-muted text-muted-foreground',
                    compact ? 'size-10' : 'size-12',
                )}
            >
                <Icon
                    className={compact ? 'size-5' : 'size-6'}
                    aria-hidden="true"
                />
            </div>

            <div className="max-w-sm space-y-1">
                <h3 className="text-sm font-semibold text-foreground">
                    {title}
                </h3>

                {description && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>

            {action && (
                <div className="mt-1">
                    {action}
                </div>
            )}
        </div>
    );
}
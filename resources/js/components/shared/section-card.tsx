import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type SectionCardProps = {
    title?: string;
    description?: string;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
    contentClassName?: string;
    noPadding?: boolean;
};

export function SectionCard({
    title,
    description,
    actions,
    children,
    className,
    contentClassName,
    noPadding = false,
}: SectionCardProps) {
    return (
        <Card
            className={cn(
                'min-w-0 gap-0 overflow-hidden rounded-lg py-0 shadow-none',
                className,
            )}
        >
            {(title || description || actions) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div className="min-w-0 space-y-0.5">
                        {title && (
                            <h2 className="text-sm font-semibold">
                                {title}
                            </h2>
                        )}

                        {description && (
                            <p className="text-xs text-muted-foreground">
                                {description}
                            </p>
                        )}
                    </div>

                    {actions && (
                        <div className="flex flex-wrap items-center gap-2">
                            {actions}
                        </div>
                    )}
                </div>
            )}

            <div
                className={cn(
                    'min-w-0',
                    !noPadding && 'p-4',
                    contentClassName,
                )}
            >
                {children}
            </div>
        </Card>
    );
}
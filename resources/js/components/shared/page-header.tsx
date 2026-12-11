import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type PageHeaderProps = {
    eyebrow?: string;
    title: string;
    description?: string;
    actions?: ReactNode;
    className?: string;
};

export function PageHeader({
    eyebrow,
    title,
    description,
    actions,
    className,
}: PageHeaderProps) {
    return (
        <header
            className={cn(
                'flex flex-wrap items-center justify-between gap-4',
                className,
            )}
        >
            <div className="min-w-0 space-y-1">
                {eyebrow && (
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C81020] dark:text-red-400">
                        {eyebrow}
                    </p>
                )}

                <h1 className="text-xl font-bold tracking-tight text-foreground">
                    {title}
                </h1>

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
        </header>
    );
}
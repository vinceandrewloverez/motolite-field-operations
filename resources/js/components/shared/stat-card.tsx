import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type StatCardProps = {
    title: string;
    value: ReactNode;
    description?: string;
    icon?: LucideIcon;
    className?: string;
};

export function StatCard({
    title,
    value,
    description,
    icon: Icon,
    className,
}: StatCardProps) {
    return (
        <Card
            className={cn(
                'min-w-0 gap-3 rounded-lg p-4 shadow-none',
                className,
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                    {title}
                </span>

                {Icon && (
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                )}
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-2xl font-bold tracking-tight tabular-nums">
                    {value}
                </span>

                {description && (
                    <span className="text-[11px] text-muted-foreground">
                        {description}
                    </span>
                )}
            </div>
        </Card>
    );
}
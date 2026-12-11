import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type PageContainerProps = {
    children: ReactNode;
    className?: string;
};

export function PageContainer({
    children,
    className,
}: PageContainerProps) {
    return (
        <div
            className={cn(
                'min-h-full min-w-0 flex-1',
                'bg-muted/40 text-foreground',
                'space-y-4 p-4 md:p-6',
                className,
            )}
        >
            {children}
        </div>
    );
}
import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type TableToolbarProps = {
    search?: string;
    onSearchChange?: (value: string) => void;
    searchPlaceholder?: string;
    filters?: ReactNode;
    actions?: ReactNode;
    className?: string;
};

export function TableToolbar({
    search = '',
    onSearchChange,
    searchPlaceholder = 'Search records...',
    filters,
    actions,
    className,
}: TableToolbarProps) {
    return (
        <div
            className={cn(
                'flex flex-wrap items-center justify-between gap-3',
                'border-b border-border px-4 py-3',
                className,
            )}
        >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {onSearchChange && (
                    <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                        <Input
                            type="search"
                            value={search}
                            onChange={(event) =>
                                onSearchChange(event.target.value)
                            }
                            placeholder={searchPlaceholder}
                            aria-label={searchPlaceholder}
                            className="h-9 pl-9 pr-9 text-xs [&::-webkit-search-cancel-button]:appearance-none"
                        />

                        {search && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Clear search"
                                onClick={() => onSearchChange('')}
                                className="absolute right-1 top-1/2 size-7 -translate-y-1/2"
                            >
                                <X className="size-3.5" />
                            </Button>
                        )}
                    </div>
                )}

                {filters}
            </div>

            {actions && (
                <div className="flex flex-wrap items-center gap-2">
                    {actions}
                </div>
            )}
        </div>
    );
}
import type { ReactNode } from 'react';
import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell,
} from '@/components/ui/table';
import Loader from '@/components/ui/loader';
import { EmptyState } from '@/components/shared/empty-state';
import { cn } from '@/lib/utils';

export type DataTableColumn<T> = {
    key: string;
    header: ReactNode;
    cell: (row: T) => ReactNode;
    className?: string;
    headerClassName?: string;
};

type DataTableProps<T> = {
    columns: DataTableColumn<T>[];
    data: T[];
    rowKey: (row: T) => string | number;
    emptyMessage?: string;
    emptyDescription?: string;
    emptyAction?: ReactNode;
    loading?: boolean;
    className?: string;
    onRowClick?: (row: T) => void;
};

export function DataTable<T>({
    columns,
    data,
    rowKey,
    emptyMessage = 'No records found',
    emptyDescription,
    emptyAction,
    loading = false,
    className,
    onRowClick,
}: DataTableProps<T>) {
    return (
        <Table
            className={className}
            aria-busy={loading}
        >
            <TableHeader>
                <TableRow className="hover:bg-transparent">
                    {columns.map((column) => (
                        <TableHead
                            key={column.key}
                            className={column.headerClassName}
                        >
                            {column.header}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>

            <TableBody>
                {loading ? (
                    <TableRow className="hover:bg-transparent">
                        <TableCell
                            colSpan={columns.length}
                            className="h-32 text-center"
                        >
                            <div className="flex items-center justify-center">
                                <Loader
                                    size="md"
                                    className="text-[#C81020] dark:text-red-400"
                                />
                            </div>
                        </TableCell>
                    </TableRow>
                ) : data.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                        <TableCell
                            colSpan={columns.length}
                            className="p-0"
                        >
                            <EmptyState
                                title={emptyMessage}
                                description={emptyDescription}
                                action={emptyAction}
                                compact
                            />
                        </TableCell>
                    </TableRow>
                ) : (
                    data.map((row) => (
                        <TableRow
                            key={rowKey(row)}
                            onClick={
                                onRowClick
                                    ? (event) => {
                                          const target =
                                              event.target as HTMLElement;

                                          if (
                                              target.closest(
                                                  'button, a, input, select, textarea, [role="button"], [role="menuitem"]',
                                              )
                                          ) {
                                              return;
                                          }

                                          onRowClick(row);
                                      }
                                    : undefined
                            }
                            tabIndex={onRowClick ? 0 : undefined}
                            onKeyDown={(event) => {
                                if (
                                    onRowClick &&
                                    event.target === event.currentTarget &&
                                    (event.key === 'Enter' ||
                                        event.key === ' ')
                                ) {
                                    event.preventDefault();
                                    onRowClick(row);
                                }
                            }}
                            className={cn(
                                onRowClick &&
                                    'cursor-pointer focus-visible:outline-2 focus-visible:outline-ring',
                            )}
                        >
                            {columns.map((column) => (
                                <TableCell
                                    key={column.key}
                                    className={column.className}
                                >
                                    {column.cell(row)}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))
                )}
            </TableBody>
        </Table>
    );
}
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';

import {
    ClipboardList,
    Search,
    Clock,
    PackageSearch,
    PackageCheck,
    ChevronRight,
    ChevronLeft,
    RefreshCw,
    X,
    type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type Project = {
    id: number;
    project_code: string;
    project_name: string;
    status: string;
    current_stage: string;
};

type Requisition = {
    id: number;
    requisition_code: string;
    status: string;
    required_date: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    items_count: number;

    project: Project | null;

    requester: {
        id: number;
        name: string;
    } | null;

    reviewer: {
        id: number;
        name: string;
    } | null;
};

type Pagination = {
    data: Requisition[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Statistics = {
    submitted: number;
    under_review: number;
    with_shortages: number;
    available: number;
    allocated: number;
    cancelled: number;
};

type Filters = {
    search: string;
    status: string;
    per_page: number;
};

type PageProps = {
    requisitions: Pagination;
    statistics: Statistics;
    filters: Filters;
};

// ==========================================
// CONFIGURATION
// ==========================================

const baseUrl = '/warehouseman/requisitions';

const statusLabels: Record<string, string> = {
    submitted: 'Submitted',
    under_review: 'Under Review',
    partially_available: 'Partially Available',
    unavailable: 'Unavailable',
    available: 'Available',
    allocated: 'Allocated',
    cancelled: 'Cancelled',
};

const statusStyles: Record<string, string> = {
    submitted:
        'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',

    under_review:
        'border-indigo-500/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',

    partially_available:
        'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

    unavailable:
        'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400',

    available:
        'border-teal-500/20 bg-teal-500/10 text-teal-700 dark:text-teal-400',

    allocated:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    cancelled:
        'border-border bg-muted text-muted-foreground',
};

// ==========================================
// FORMATTERS
// ==========================================

function formatNumber(value: number) {
    return new Intl.NumberFormat('en-PH').format(value);
}

function formatDate(value?: string | null) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '—';
    }

    return date.toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
    });
}

function formatDateTime(value?: string | null) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '—';
    }

    return date.toLocaleString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
    });
}

function formatLabel(value?: string | null) {
    if (!value) return '—';

    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

// ==========================================
// MATERIAL REQUISITIONS DIRECTORY
// ==========================================

export default function WarehousemanRequisitions() {
    const {
        requisitions,
        statistics,
        filters,
    } = usePage<PageProps>().props;

    const [search, setSearch] = useState(
        filters.search ?? ''
    );

    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setSearch(filters.search ?? '');
    }, [filters.search]);

    // ======================================
    // SERVER-SIDE FILTERING
    // ======================================

    function applyFilters(
        changes: Partial<Filters> = {},
        page = 1
    ) {
        if (loading) return;

        router.get(
            baseUrl,
            {
                ...filters,
                search: search.trim(),
                ...changes,
                page,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,

                onStart: () => setLoading(true),

                onFinish: () => setLoading(false),
            }
        );
    }

    function submitSearch(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        applyFilters({
            search: search.trim(),
        });
    }

    function clearFilters() {
        setSearch('');

        applyFilters({
            search: '',
            status: 'all',
        });
    }

    function toggleStatus(status: string) {
        applyFilters({
            status:
                filters.status === status
                    ? 'all'
                    : status,
        });
    }

    const hasFilters =
        Boolean(filters.search)
        || filters.status !== 'all';

    // ======================================
    // PAGINATION
    // ======================================

    const currentPage = requisitions.current_page;

    const lastPage = requisitions.last_page;

    const pageNumbers = Array.from(
        new Set([
            1,
            currentPage - 1,
            currentPage,
            currentPage + 1,
            lastPage,
        ])
    )
        .filter(page =>
            page >= 1 && page <= lastPage
        )
        .sort((a, b) => a - b);

    return (
        <>
            <Head title="Material Requisitions" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Warehouse Inventory
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Material Requisitions
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Review and process material requests
                            from Field Operations.
                        </p>
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() =>
                            router.reload({
                                onStart: () =>
                                    setLoading(true),

                                onFinish: () =>
                                    setLoading(false),
                            })
                        }
                    >
                        <RefreshCw
                            size={15}
                            className={
                                loading
                                    ? 'animate-spin'
                                    : ''
                            }
                        />

                        Refresh
                    </Button>

                </header>

                {/* STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                    <StatCard
                        title="Incoming Requests"
                        value={statistics.submitted}
                        description="Awaiting warehouse review"
                        icon={ClipboardList}
                        color="text-blue-600 dark:text-blue-400"
                        active={
                            filters.status === 'submitted'
                        }
                        disabled={loading}
                        onClick={() =>
                            toggleStatus('submitted')
                        }
                    />

                    <StatCard
                        title="Under Review"
                        value={statistics.under_review}
                        description="Availability checking"
                        icon={Clock}
                        color="text-indigo-600 dark:text-indigo-400"
                        active={
                            filters.status === 'under_review'
                        }
                        disabled={loading}
                        onClick={() =>
                            toggleStatus('under_review')
                        }
                    />

                    <StatCard
                        title="With Shortages"
                        value={statistics.with_shortages}
                        description="Partial or unavailable stock"
                        icon={PackageSearch}
                        color="text-amber-600 dark:text-amber-400"
                    />

                    <StatCard
                        title="Ready for Allocation"
                        value={statistics.available}
                        description="Confirmed availability"
                        icon={PackageCheck}
                        color="text-emerald-600 dark:text-emerald-400"
                        active={
                            filters.status === 'available'
                        }
                        disabled={loading}
                        onClick={() =>
                            toggleStatus('available')
                        }
                    />

                </section>

                {/* REQUISITION DIRECTORY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    {/* TABLE HEADER */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">

                                <ClipboardList
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Material Requests
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Submitted material requisitions
                                from registered projects.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {formatNumber(requisitions.total)}
                            {' '}
                            {requisitions.total === 1
                                ? 'requisition'
                                : 'requisitions'}
                        </span>

                    </div>

                    {/* STATUS SUMMARY */}

                    <div className="flex flex-wrap items-center gap-4 border-b bg-muted/30 px-4 py-3 text-xs">

                        <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                                toggleStatus('allocated')
                            }
                            className="text-emerald-600 hover:underline dark:text-emerald-400"
                        >
                            {formatNumber(statistics.allocated)}
                            {' allocated'}
                        </button>

                        <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                                toggleStatus('cancelled')
                            }
                            className="text-muted-foreground hover:underline"
                        >
                            {formatNumber(statistics.cancelled)}
                            {' cancelled'}
                        </button>

                    </div>

                    {/* SEARCH AND FILTERS */}

                    <div className="flex flex-wrap items-center gap-2 border-b p-4">

                        <form
                            onSubmit={submitSearch}
                            className="flex min-w-[220px] flex-1 gap-2"
                        >

                            <div className="relative min-w-0 flex-1">

                                <Search
                                    size={16}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                />

                                <Input
                                    aria-label="Search requisitions"
                                    placeholder="Search requisition, project, or requester..."
                                    className="pl-9"
                                    value={search}
                                    maxLength={255}
                                    onChange={event =>
                                        setSearch(
                                            event.target.value
                                        )
                                    }
                                />

                            </div>

                            <Button
                                type="submit"
                                variant="outline"
                                disabled={loading}
                            >
                                Search
                            </Button>

                        </form>

                        {/* STATUS FILTER */}

                        <select
                            aria-label="Requisition status"
                            value={filters.status}
                            disabled={loading}
                            onChange={event =>
                                applyFilters({
                                    status: event.target.value,
                                })
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">
                                All Statuses
                            </option>

                            {Object.entries(statusLabels).map(
                                ([value, label]) => (
                                    <option
                                        key={value}
                                        value={value}
                                    >
                                        {label}
                                    </option>
                                )
                            )}

                        </select>

                        {/* RECORDS PER PAGE */}

                        <select
                            aria-label="Records per page"
                            value={filters.per_page}
                            disabled={loading}
                            onChange={event =>
                                applyFilters({
                                    per_page: Number(
                                        event.target.value
                                    ),
                                })
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value={25}>
                                25 per page
                            </option>

                            <option value={50}>
                                50 per page
                            </option>

                            <option value={100}>
                                100 per page
                            </option>
                        </select>

                        {hasFilters && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={loading}
                                onClick={clearFilters}
                            >
                                <X size={14} />
                                Clear
                            </Button>
                        )}

                    </div>

                    {/* REQUISITIONS TABLE */}

                    <div
                        aria-busy={loading}
                        className={`overflow-x-auto transition-opacity ${
                            loading ? 'opacity-50' : ''
                        }`}
                    >

                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">

                                <tr>
                                    {[
                                        'Requisition',
                                        'Project',
                                        'Requested By',
                                        'Materials',
                                        'Required Date',
                                        'Submitted',
                                        'Status',
                                        'Actions',
                                    ].map(heading => (
                                        <th
                                            key={heading}
                                            className="whitespace-nowrap px-4 py-3 font-medium"
                                        >
                                            {heading}
                                        </th>
                                    ))}
                                </tr>

                            </thead>

                            <tbody className="divide-y">

                                {requisitions.data.length === 0 ? (

                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-16 text-center"
                                        >

                                            <ClipboardList
                                                size={36}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                {hasFilters
                                                    ? 'No matching requisitions'
                                                    : 'No incoming requisitions yet'}
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {hasFilters
                                                    ? 'Try adjusting your search or filters.'
                                                    : 'Submitted material requests from Field Operations will appear here.'}
                                            </p>

                                            {hasFilters && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="mt-4"
                                                    disabled={loading}
                                                    onClick={clearFilters}
                                                >
                                                    Clear Filters
                                                </Button>
                                            )}

                                        </td>
                                    </tr>

                                ) : (

                                    requisitions.data.map(
                                        requisition => (

                                            <tr
                                                key={requisition.id}
                                                className="cursor-pointer transition-colors hover:bg-muted/50"
                                                onClick={() =>
                                                    router.visit(
                                                        `${baseUrl}/${requisition.id}`
                                                    )
                                                }
                                            >

                                                {/* REQUISITION CODE */}

                                                <td className="min-w-[140px] px-4 py-4">

                                                    <Link
                                                        href={`${baseUrl}/${requisition.id}`}
                                                        className="text-sm font-medium hover:underline"
                                                        onClick={event =>
                                                            event.stopPropagation()
                                                        }
                                                    >
                                                        {requisition.requisition_code}
                                                    </Link>

                                                    {requisition.reviewer && (
                                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                                            Reviewer: {requisition.reviewer.name}
                                                        </p>
                                                    )}

                                                </td>

                                                {/* PROJECT */}

                                                <td className="min-w-[240px] px-4 py-4">

                                                    <p className="font-mono text-[11px] text-muted-foreground">
                                                        {requisition.project?.project_code ?? '—'}
                                                    </p>

                                                    <p className="mt-1 text-xs font-medium">
                                                        {requisition.project?.project_name ?? '—'}
                                                    </p>

                                                    <p className="mt-1 text-[11px] text-muted-foreground">
                                                        {formatLabel(
                                                            requisition.project?.current_stage
                                                        )}
                                                    </p>

                                                </td>

                                                {/* REQUESTER */}

                                                <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                    {requisition.requester?.name ?? '—'}
                                                </td>

                                                {/* MATERIAL COUNT */}

                                                <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">
                                                    {requisition.items_count}
                                                    {' '}
                                                    {requisition.items_count === 1
                                                        ? 'item'
                                                        : 'items'}
                                                </td>

                                                {/* REQUIRED DATE */}

                                                <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                    {formatDate(
                                                        requisition.required_date
                                                    )}
                                                </td>

                                                {/* SUBMISSION DATE */}

                                                <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                    {formatDateTime(
                                                        requisition.submitted_at
                                                    )}
                                                </td>

                                                {/* STATUS */}

                                                <td className="whitespace-nowrap px-4 py-4">

                                                    <StatusBadge
                                                        status={
                                                            requisition.status
                                                        }
                                                    />

                                                </td>

                                                {/* ACTIONS */}

                                                <td className="px-4 py-4">

                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        asChild
                                                    >
                                                        <Link
                                                            href={`${baseUrl}/${requisition.id}`}
                                                            title="Open Requisition"
                                                            aria-label={`Open ${requisition.requisition_code}`}
                                                            onClick={event =>
                                                                event.stopPropagation()
                                                            }
                                                        >
                                                            <ChevronRight
                                                                size={17}
                                                            />
                                                        </Link>
                                                    </Button>

                                                </td>

                                            </tr>

                                        )
                                    )

                                )}

                            </tbody>

                        </table>

                    </div>

                    {/* PAGINATION FOOTER */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">

                        <p className="text-xs text-muted-foreground">
                            Showing {formatNumber(requisitions.from ?? 0)}
                            {'–'}
                            {formatNumber(requisitions.to ?? 0)}
                            {' of '}
                            {formatNumber(requisitions.total)}
                            {' requisitions'}
                        </p>

                        <div className="flex items-center gap-1">

                            <Button
                                variant="outline"
                                size="icon"
                                className="size-8"
                                aria-label="Previous page"
                                disabled={
                                    loading || currentPage <= 1
                                }
                                onClick={() =>
                                    applyFilters(
                                        {},
                                        currentPage - 1
                                    )
                                }
                            >
                                <ChevronLeft size={15} />
                            </Button>

                            {pageNumbers.map((page, index) => (

                                <div
                                    key={page}
                                    className="flex items-center gap-1"
                                >

                                    {index > 0 &&
                                        page - pageNumbers[index - 1] > 1 && (
                                            <span className="px-1 text-xs text-muted-foreground">
                                                ...
                                            </span>
                                        )}

                                    <Button
                                        variant={
                                            currentPage === page
                                                ? 'default'
                                                : 'outline'
                                        }
                                        size="sm"
                                        className="h-8 min-w-8 px-2 text-xs"
                                        disabled={loading}
                                        aria-current={
                                            currentPage === page
                                                ? 'page'
                                                : undefined
                                        }
                                        onClick={() =>
                                            applyFilters({}, page)
                                        }
                                    >
                                        {page}
                                    </Button>

                                </div>

                            ))}

                            <Button
                                variant="outline"
                                size="icon"
                                className="size-8"
                                aria-label="Next page"
                                disabled={
                                    loading ||
                                    currentPage >= lastPage
                                }
                                onClick={() =>
                                    applyFilters(
                                        {},
                                        currentPage + 1
                                    )
                                }
                            >
                                <ChevronRight size={15} />
                            </Button>

                        </div>

                    </div>

                </section>

            </main>
        </>
    );
}

// ==========================================
// STATISTIC CARD
// ==========================================

function StatCard({
    title,
    value,
    description,
    icon: Icon,
    color = 'text-muted-foreground',
    active = false,
    disabled = false,
    onClick,
}: {
    title: string;
    value: number;
    description: string;
    icon: LucideIcon;
    color?: string;
    active?: boolean;
    disabled?: boolean;
    onClick?: () => void;
}) {
    const content = (
        <>
            <div className="flex items-center justify-between gap-2">

                <p className="text-xs font-medium text-muted-foreground">
                    {title}
                </p>

                <Icon
                    size={18}
                    className={color}
                />

            </div>

            <p className={`mt-3 text-2xl font-semibold tracking-tight tabular-nums ${color}`}>
                {formatNumber(value)}
            </p>

            <p className="mt-1 text-[11px] text-muted-foreground">
                {description}
            </p>
        </>
    );

    if (!onClick) {
        return (
            <div className="rounded-lg border bg-card p-4">
                {content}
            </div>
        );
    }

    return (
        <button
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={onClick}
            className={`rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/30 ${
                active ? 'ring-1 ring-red-700' : ''
            }`}
        >
            {content}
        </button>
    );
}

// ==========================================
// STATUS BADGE
// ==========================================

function StatusBadge({
    status,
}: {
    status: string;
}) {
    return (
        <span
            className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
                statusStyles[status]
                    ?? 'border-border bg-muted text-muted-foreground'
            }`}
        >
            {statusLabels[status] ?? formatLabel(status)}
        </span>
    );
}
import { Head, usePage } from '@inertiajs/react';

import {
    Database,
    ClipboardList,
    PackageSearch,
    PackageCheck,
    Clock,
    AlertCircle,
    CheckCircle2,
    Layers,
    type LucideIcon,
} from 'lucide-react';

// ==========================================
// TYPES
// ==========================================

type Statistics = {
    total_materials: number;
    active_materials: number;
    inactive_materials: number;
    materials_for_review: number;
    incoming_requisitions: number;
    under_review: number;
    with_shortages: number;
    ready_for_allocation: number;
    allocated_requisitions: number;
};

type Requisition = {
    id: number;
    requisition_code: string;
    status: string;
    required_date: string | null;
    submitted_at: string | null;
    items_count: number;

    project: {
        id: number;
        project_code: string;
        project_name: string;
    } | null;

    requester: {
        id: number;
        name: string;
    } | null;
};

type PageProps = {
    statistics: Statistics;
    recent_requisitions: Requisition[];
};

// ==========================================
// STATUS CONFIGURATION
// ==========================================

const statusLabels: Record<string, string> = {
    draft: 'Draft',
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
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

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

// ==========================================
// DASHBOARD
// ==========================================

export default function WarehousemanDashboard() {
    const {
        statistics,
        recent_requisitions = [],
    } = usePage<PageProps>().props;

    const overview = [
        {
            label: 'Incoming Requisitions',
            value: statistics.incoming_requisitions,
            color: 'bg-blue-500',
        },
        {
            label: 'Under Review',
            value: statistics.under_review,
            color: 'bg-indigo-500',
        },
        {
            label: 'With Shortages',
            value: statistics.with_shortages,
            color: 'bg-amber-500',
        },
        {
            label: 'Ready for Allocation',
            value: statistics.ready_for_allocation,
            color: 'bg-teal-500',
        },
        {
            label: 'Allocated',
            value: statistics.allocated_requisitions,
            color: 'bg-emerald-500',
        },
    ];

    const totalRequisitions = overview.reduce(
        (total, item) => total + item.value,
        0
    );

    return (
        <>
            <Head title="Warehouseman Dashboard" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                        Warehouse Inventory
                    </p>

                    <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                        Dashboard
                    </h1>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Monitor material requests and warehouse operations.
                    </p>
                </header>

                {/* KEY STATISTICS */}

                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

                    <StatCard
                        title="Material Master"
                        value={statistics.total_materials}
                        description="Registered material codes"
                        icon={Database}
                    />

                    <StatCard
                        title="Incoming Requisitions"
                        value={statistics.incoming_requisitions}
                        description="Awaiting warehouse review"
                        icon={ClipboardList}
                    />

                    <StatCard
                        title="With Shortages"
                        value={statistics.with_shortages}
                        description="Insufficient material availability"
                        icon={PackageSearch}
                        color="text-amber-600 dark:text-amber-400"
                    />

                    <StatCard
                        title="Ready for Allocation"
                        value={statistics.ready_for_allocation}
                        description="Confirmed material availability"
                        icon={PackageCheck}
                        color="text-emerald-600 dark:text-emerald-400"
                    />

                </section>

                {/* OVERVIEW SECTIONS */}

                <div className="grid min-w-0 gap-5 lg:grid-cols-2">

                    {/* REQUISITION OVERVIEW */}

                    <section className="rounded-lg border bg-card">

                        <div className="border-b p-4">

                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <ClipboardList
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Requisition Overview
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Distribution of warehouse requests.
                            </p>

                        </div>

                        <div className="space-y-5 p-4">

                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Total Tracked Requisitions
                                </p>

                                <p className="mt-1 text-2xl font-semibold tabular-nums">
                                    {formatNumber(totalRequisitions)}
                                </p>
                            </div>

                            {/* DISTRIBUTION BAR */}

                            <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">

                                {overview.map(item => (
                                    <div
                                        key={item.label}
                                        className={item.color}
                                        style={{
                                            width: `${
                                                totalRequisitions > 0
                                                    ? item.value
                                                        / totalRequisitions
                                                        * 100
                                                    : 0
                                            }%`,
                                        }}
                                        title={`${item.label}: ${item.value}`}
                                    />
                                ))}

                            </div>

                            <div className="space-y-3">

                                {overview.map(item => (
                                    <div
                                        key={item.label}
                                        className="flex items-center justify-between gap-3"
                                    >

                                        <div className="flex items-center gap-2">

                                            <span
                                                className={`size-2.5 rounded-full ${item.color}`}
                                            />

                                            <span className="text-xs text-muted-foreground">
                                                {item.label}
                                            </span>

                                        </div>

                                        <span className="text-sm font-medium tabular-nums">
                                            {formatNumber(item.value)}
                                        </span>

                                    </div>
                                ))}

                            </div>

                        </div>

                    </section>

                    {/* MATERIAL MASTER OVERVIEW */}

                    <section className="rounded-lg border bg-card">

                        <div className="border-b p-4">

                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <Database
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Material Master
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                GEMI material reference records.
                            </p>

                        </div>

                        <div className="divide-y px-4">

                            <SummaryRow
                                icon={Layers}
                                label="Registered Materials"
                                description="Total imported material codes"
                                value={statistics.total_materials}
                            />

                            <SummaryRow
                                icon={CheckCircle2}
                                label="Active Materials"
                                description="Materials marked as active"
                                value={statistics.active_materials}
                                color="text-emerald-600 dark:text-emerald-400"
                            />

                            <SummaryRow
                                icon={AlertCircle}
                                label="Inactive Materials"
                                description="Discontinued or unusable records"
                                value={statistics.inactive_materials}
                                color="text-red-600 dark:text-red-400"
                            />

                            <SummaryRow
                                icon={Clock}
                                label="Requires Review"
                                description="Records flagged for verification"
                                value={statistics.materials_for_review}
                                color="text-amber-600 dark:text-amber-400"
                            />

                        </div>

                    </section>

                </div>

                {/* RECENT REQUISITIONS */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>

                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <ClipboardList
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Recent Material Requisitions
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Latest submitted requests from Field Operations.
                            </p>

                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {recent_requisitions.length} recent
                        </span>

                    </div>

                    <div className="overflow-x-auto">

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

                                {recent_requisitions.length === 0 ? (

                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-16 text-center"
                                        >

                                            <ClipboardList
                                                size={36}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                No incoming requisitions yet
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Submitted material requests
                                                from Field Operations
                                                will appear here.
                                            </p>

                                        </td>
                                    </tr>

                                ) : (

                                    recent_requisitions.map(requisition => (

                                        <tr
                                            key={requisition.id}
                                            className="transition-colors hover:bg-muted/50"
                                        >

                                            <td className="whitespace-nowrap px-4 py-4 font-medium">
                                                {requisition.requisition_code}
                                            </td>

                                            <td className="min-w-[220px] px-4 py-4">

                                                <p className="font-mono text-[11px] text-muted-foreground">
                                                    {requisition.project?.project_code ?? '—'}
                                                </p>

                                                <p className="mt-1 text-xs font-medium">
                                                    {requisition.project?.project_name ?? '—'}
                                                </p>

                                            </td>

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {requisition.requester?.name ?? '—'}
                                            </td>

                                            <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">
                                                {requisition.items_count}{' '}
                                                {requisition.items_count === 1
                                                    ? 'item'
                                                    : 'items'}
                                            </td>

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {formatDate(requisition.required_date)}
                                            </td>

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {formatDate(requisition.submitted_at)}
                                            </td>

                                            <td className="whitespace-nowrap px-4 py-4">

                                                <StatusBadge
                                                    status={requisition.status}
                                                />

                                            </td>

                                        </tr>

                                    ))

                                )}

                            </tbody>

                        </table>

                    </div>

                    <div className="border-t px-4 py-3 text-xs text-muted-foreground">
                        Showing {recent_requisitions.length} recent requisitions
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
}: {
    title: string;
    value: number;
    description: string;
    icon: LucideIcon;
    color?: string;
}) {
    return (
        <div className="rounded-lg border bg-card p-4">

            <div className="flex items-center justify-between gap-2">

                <p className="text-xs font-medium text-muted-foreground">
                    {title}
                </p>

                <Icon
                    size={18}
                    className={color}
                />

            </div>

            <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">
                {formatNumber(value)}
            </p>

            <p className="mt-1 text-[11px] text-muted-foreground">
                {description}
            </p>

        </div>
    );
}

// ==========================================
// SUMMARY ROW
// ==========================================

function SummaryRow({
    icon: Icon,
    label,
    description,
    value,
    color = 'text-muted-foreground',
}: {
    icon: LucideIcon;
    label: string;
    description: string;
    value: number;
    color?: string;
}) {
    return (
        <div className="flex items-center gap-3 py-4">

            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted/50">

                <Icon
                    size={18}
                    className={color}
                />

            </div>

            <div className="min-w-0 flex-1">

                <p className="text-xs font-medium">
                    {label}
                </p>

                <p className="mt-1 text-[11px] text-muted-foreground">
                    {description}
                </p>

            </div>

            <span className="text-sm font-semibold tabular-nums">
                {formatNumber(value)}
            </span>

        </div>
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
            {statusLabels[status] ?? status}
        </span>
    );
}
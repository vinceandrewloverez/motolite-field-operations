import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';

import {
    PackageCheck,
    PackageMinus,
    Package,
    Search,
    Clock,
    CheckCircle2,
    Ban,
    Eye,
    History,
    X,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    AlertCircle,
    Loader2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type User = {
    id: number;
    name: string;
};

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
    project: Project | null;
};

type RequisitionItem = {
    id: number;
    material_code: string | null;
    description: string;
    unit: string;
    requisition: Requisition | null;
};

type Inventory = {
    id: number;
    on_hand_quantity: string;
    reserved_quantity: string;
    available_quantity: string;
    storage_location: string | null;

    material: {
        id: number;
        material_code: string;
        description: string;
        unit: string;
    };
};

type Permissions = {
    can_release: boolean;
    can_cancel: boolean;
};

type Allocation = {
    id: number;
    allocation_code: string;
    allocated_quantity: string;
    released_quantity: string;
    cancelled_quantity: string;
    remaining_quantity: string;
    status: string;
    status_label: string;

    allocated_at: string;
    released_at: string | null;
    cancelled_at: string | null;

    remarks: string | null;
    cancellation_reason: string | null;

    inventory: Inventory;
    requisition_item: RequisitionItem;

    allocator: User | null;
    releaser: User | null;
    canceller: User | null;

    permissions: Permissions;
};

type Movement = {
    id: number;
    movement_code: string;
    movement_type: string;
    movement_label: string;
    quantity: string;

    on_hand_before: string;
    on_hand_after: string;

    reserved_before: string;
    reserved_after: string;

    reference_number: string | null;
    remarks: string | null;
    performed_at: string;
    performer: User | null;
};

type Pagination = {
    data: Allocation[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Statistics = {
    total: number;
    active: number;
    reserved: number;
    partially_released: number;
    released: number;
    cancelled: number;
    closed: number;
};

type Filters = {
    search: string;
    status: string;
    per_page: number;
};

type PageProps = {
    allocations: Pagination;
    statistics: Statistics;
    filters: Filters;
};

type ModalMode =
    | 'view'
    | 'release'
    | 'cancel'
    | 'history'
    | null;

// ==========================================
// CONFIGURATION
// ==========================================

const baseUrl = '/warehouseman/allocations';

const statusLabels: Record<string, string> = {
    reserved: 'Reserved',
    partially_released: 'Partially Released',
    released: 'Released',
    cancelled: 'Cancelled',
    closed: 'Closed',
};

const statusStyles: Record<string, string> = {
    reserved:
        'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

    partially_released:
        'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',

    released:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    cancelled:
        'border-border bg-muted text-muted-foreground',

    closed:
        'border-border bg-muted text-muted-foreground',
};

const modalTitles: Record<string, string> = {
    view: 'Allocation Details',
    release: 'Release Materials',
    cancel: 'Cancel Reservation',
    history: 'Transaction History',
};

// ==========================================
// FORMATTERS
// ==========================================

function formatQuantity(value?: string | null) {
    if (value === null || value === undefined) {
        return '—';
    }

    return String(value)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '');
}

function formatDate(value?: string | null) {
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
// ALLOCATIONS PAGE
// ==========================================

export default function WarehousemanAllocations() {
    const {
        allocations,
        statistics,
        filters,
    } = usePage<PageProps>().props;

    const [search, setSearch] = useState(
        filters.search ?? ''
    );

    const [loading, setLoading] = useState(false);

    const [modal, setModal] =
        useState<ModalMode>(null);

    const [selected, setSelected] =
        useState<Allocation | null>(null);

    const [movements, setMovements] =
        useState<Movement[]>([]);

    const [loadingDetails, setLoadingDetails] =
        useState(false);

    const [detailsReady, setDetailsReady] =
        useState(false);

    const [processing, setProcessing] =
        useState(false);

    const [quantity, setQuantity] = useState('');
    const [remarks, setRemarks] = useState('');
    const [reason, setReason] = useState('');

    const [errors, setErrors] =
        useState<Record<string, string>>({});

    const [notice, setNotice] = useState('');

    // ======================================
    // FILTERS
    // ======================================

    useEffect(() => {
        setSearch(filters.search ?? '');
    }, [filters.search]);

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

    // ======================================
    // MODAL MANAGEMENT
    // ======================================

    function openModal(
        mode: ModalMode,
        allocation: Allocation
    ) {
        setSelected(allocation);
        setQuantity(
            formatQuantity(allocation.remaining_quantity)
        );

        setRemarks('');
        setReason('');
        setErrors({});
        setMovements([]);
        setDetailsReady(false);
        setModal(mode);
    }

    function closeModal() {
        if (processing) return;

        setModal(null);
        setSelected(null);
        setMovements([]);
        setErrors({});
        setDetailsReady(false);
        setQuantity('');
        setRemarks('');
        setReason('');
    }

    const allocationId = selected?.id;

    // ======================================
    // RETRIEVE CURRENT ALLOCATION DETAILS
    // ======================================

    useEffect(() => {
        if (!allocationId || !modal) return;

        const controller = new AbortController();

        async function loadDetails() {
            setLoadingDetails(true);
            setDetailsReady(false);

            try {
                const response = await fetch(
                    `${baseUrl}/${allocationId}`,
                    {
                        headers: {
                            Accept: 'application/json',
                        },
                        signal: controller.signal,
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        'Unable to retrieve allocation.'
                    );
                }

                const data = await response.json();

                if (!controller.signal.aborted) {
                    setSelected({
                        ...data.allocation,
                        permissions: data.permissions,
                    });

                    setQuantity(
                        formatQuantity(
                            data.allocation.remaining_quantity
                        )
                    );

                    setMovements(data.movements ?? []);
                    setDetailsReady(true);
                }
            } catch {
                if (!controller.signal.aborted) {
                    setErrors({
                        details:
                            'Unable to retrieve current allocation details.',
                    });
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingDetails(false);
                }
            }
        }

        loadDetails();

        return () => controller.abort();
    }, [allocationId, modal]);

    // ======================================
    // TRANSACTION VALIDATION
    // ======================================

    function validateTransaction() {
        const nextErrors: Record<string, string> = {};

        if (!selected || !detailsReady) {
            return false;
        }

        if (
            !/^\d{1,11}(\.\d{1,4})?$/.test(
                quantity.trim()
            ) ||
            Number(quantity) <= 0
        ) {
            nextErrors.quantity =
                'Enter a positive quantity with up to four decimal places.';
        }

        if (
            Number(quantity) >
            Number(selected.remaining_quantity)
        ) {
            nextErrors.quantity =
                'Quantity exceeds the remaining reservation.';
        }

        if (
            modal === 'release' &&
            !selected.permissions.can_release
        ) {
            nextErrors.allocation =
                'This allocation cannot currently be released.';
        }

        if (modal === 'cancel') {
            if (!selected.permissions.can_cancel) {
                nextErrors.allocation =
                    'This reservation cannot currently be cancelled.';
            }

            if (!reason.trim()) {
                nextErrors.reason =
                    'A cancellation reason is required.';
            }
        }

        setErrors(nextErrors);

        return Object.keys(nextErrors).length === 0;
    }

    // ======================================
    // RELEASE / CANCEL TRANSACTION
    // ======================================

    function submitTransaction(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (
            processing ||
            loadingDetails ||
            !selected ||
            !detailsReady ||
            !['release', 'cancel'].includes(modal ?? '')
        ) return;

        if (!validateTransaction()) return;

        const action = modal;

        const payload =
            action === 'release'
                ? {
                    quantity: quantity.trim(),
                    remarks: remarks.trim(),
                }
                : {
                    quantity: quantity.trim(),
                    reason: reason.trim(),
                };

        router.post(
            `${baseUrl}/${selected.id}/${action}`,
            payload,
            {
                preserveScroll: true,

                onStart: () => setProcessing(true),

                onSuccess: () => {
                    setModal(null);
                    setSelected(null);
                    setErrors({});
                    setDetailsReady(false);

                    setNotice(
                        action === 'release'
                            ? 'Material release recorded successfully.'
                            : 'Reservation cancelled successfully.'
                    );
                },

                onError: serverErrors =>
                    setErrors(serverErrors),

                onFinish: () => setProcessing(false),
            }
        );
    }

    const hasFilters =
        Boolean(filters.search) ||
        filters.status !== 'all';

    const isTransaction =
        modal === 'release' || modal === 'cancel';

    const canSubmit =
        detailsReady &&
        selected !== null &&
        (
            modal === 'release'
                ? selected.permissions.can_release
                : modal === 'cancel'
                    ? selected.permissions.can_cancel
                    : false
        );

    return (
        <>
            <Head title="Material Allocations" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Warehouse Inventory
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Material Allocations
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Monitor reserved materials and
                            manage project stock releases.
                        </p>
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() =>
                            router.reload({
                                onStart: () => setLoading(true),
                                onFinish: () => setLoading(false),
                            })
                        }
                    >
                        <RefreshCw
                            size={15}
                            className={loading ? 'animate-spin' : ''}
                        />

                        Refresh
                    </Button>

                </header>

                {/* SUCCESS MESSAGE */}

                {notice && (
                    <div
                        role="status"
                        className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-400"
                    >
                        <div className="flex items-center gap-2">
                            <CheckCircle2 size={16}/>
                            {notice}
                        </div>

                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Dismiss notification"
                            onClick={() => setNotice('')}
                        >
                            <X size={15}/>
                        </Button>
                    </div>
                )}

                {/* STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                    {[
                        {
                            title: 'Active Reservations',
                            value: statistics.active,
                            status: 'active',
                            icon: Package,
                            color: 'text-amber-600 dark:text-amber-400',
                        },
                        {
                            title: 'Partially Released',
                            value: statistics.partially_released,
                            status: 'partially_released',
                            icon: Clock,
                            color: 'text-blue-600 dark:text-blue-400',
                        },
                        {
                            title: 'Fully Released',
                            value: statistics.released,
                            status: 'released',
                            icon: CheckCircle2,
                            color: 'text-emerald-600 dark:text-emerald-400',
                        },
                        {
                            title: 'Cancelled',
                            value: statistics.cancelled,
                            status: 'cancelled',
                            icon: Ban,
                            color: 'text-muted-foreground',
                        },
                    ].map(stat => (
                        <button
                            key={stat.status}
                            type="button"
                            disabled={loading}
                            aria-pressed={
                                filters.status === stat.status
                            }
                            onClick={() =>
                                toggleStatus(stat.status)
                            }
                            className={`rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/30 ${
                                filters.status === stat.status
                                    ? 'ring-1 ring-red-700'
                                    : ''
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">

                                <p className="text-xs text-muted-foreground">
                                    {stat.title}
                                </p>

                                <stat.icon
                                    size={18}
                                    className={stat.color}
                                />

                            </div>

                            <p className={`mt-3 text-2xl font-semibold tabular-nums ${stat.color}`}>
                                {stat.value.toLocaleString('en-PH')}
                            </p>

                        </button>
                    ))}

                </section>

                {/* ALLOCATION DIRECTORY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <PackageCheck
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Allocated Materials
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Material reservations associated
                                with project requisitions.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {statistics.total} allocations
                        </span>

                    </div>

                    {/* SEARCH AND FILTERS */}

                    <div className="flex flex-wrap items-center gap-2 border-b p-4">

                        <form
                            className="flex min-w-[220px] flex-1 gap-2"
                            onSubmit={event => {
                                event.preventDefault();
                                applyFilters();
                            }}
                        >

                            <div className="relative min-w-0 flex-1">

                                <Search
                                    size={16}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                />

                                <Input
                                    aria-label="Search allocations"
                                    placeholder="Search allocation, material or project..."
                                    className="pl-9"
                                    maxLength={255}
                                    value={search}
                                    onChange={event =>
                                        setSearch(event.target.value)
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

                        <select
                            aria-label="Allocation status"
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

                            <option value="active">
                                Active Reservations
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

                        <select
                            aria-label="Records per page"
                            value={filters.per_page}
                            disabled={loading}
                            onChange={event =>
                                applyFilters({
                                    per_page: Number(event.target.value),
                                })
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value={25}>25 per page</option>
                            <option value={50}>50 per page</option>
                            <option value={100}>100 per page</option>
                        </select>

                        {hasFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={loading}
                                onClick={clearFilters}
                            >
                                <X size={14}/>
                                Clear
                            </Button>
                        )}

                    </div>

                    {/* ALLOCATIONS TABLE */}

                    <div
                        aria-busy={loading}
                        className={`overflow-x-auto ${
                            loading ? 'opacity-50' : ''
                        }`}
                    >

                        <table className="w-full text-left text-xs">

                            <thead className="border-b bg-muted/50 text-muted-foreground">

                                <tr>
                                    {[
                                        'Allocation',
                                        'Material',
                                        'Project / Requisition',
                                        'Allocated',
                                        'Released',
                                        'Cancelled',
                                        'Remaining',
                                        'Unit',
                                        'Status',
                                        'Actions',
                                    ].map(heading => (
                                        <th
                                            key={heading}
                                            className="whitespace-nowrap px-3 py-3 font-medium"
                                        >
                                            {heading}
                                        </th>
                                    ))}
                                </tr>

                            </thead>

                            <tbody className="divide-y">

                                {allocations.data.map(allocation => {

                                    const requisition =
                                        allocation.requisition_item?.requisition;

                                    const project =
                                        requisition?.project;

                                    return (
                                        <tr
                                            key={allocation.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >

                                            <td className="min-w-[140px] px-3 py-4">

                                                <button
                                                    type="button"
                                                    className="font-medium hover:underline"
                                                    onClick={() =>
                                                        openModal('view', allocation)
                                                    }
                                                >
                                                    {allocation.allocation_code}
                                                </button>

                                                <p className="mt-1 text-[11px] text-muted-foreground">
                                                    {formatDate(allocation.allocated_at)}
                                                </p>

                                            </td>

                                            <td className="min-w-[220px] px-3 py-4">

                                                <p className="font-mono text-[11px] text-muted-foreground">
                                                    {allocation.inventory.material.material_code}
                                                </p>

                                                <p className="mt-1 font-medium">
                                                    {allocation.inventory.material.description}
                                                </p>

                                            </td>

                                            <td className="min-w-[220px] px-3 py-4">

                                                <p className="font-medium">
                                                    {project?.project_name ?? '—'}
                                                </p>

                                                {requisition && (
                                                    <Link
                                                        href={`/warehouseman/requisitions/${requisition.id}`}
                                                        className="mt-1 block text-muted-foreground hover:underline"
                                                    >
                                                        {requisition.requisition_code}
                                                    </Link>
                                                )}

                                            </td>

                                            <td className="px-3 py-4 tabular-nums">
                                                {formatQuantity(allocation.allocated_quantity)}
                                            </td>

                                            <td className="px-3 py-4 tabular-nums text-emerald-600 dark:text-emerald-400">
                                                {formatQuantity(allocation.released_quantity)}
                                            </td>

                                            <td className="px-3 py-4 tabular-nums text-muted-foreground">
                                                {formatQuantity(allocation.cancelled_quantity)}
                                            </td>

                                            <td className="px-3 py-4 font-semibold tabular-nums">
                                                {formatQuantity(allocation.remaining_quantity)}
                                            </td>

                                            <td className="px-3 py-4">
                                                {allocation.inventory.material.unit}
                                            </td>

                                            <td className="whitespace-nowrap px-3 py-4">
                                                <StatusBadge
                                                    status={allocation.status}
                                                />
                                            </td>

                                            <td className="px-3 py-4">

                                                <div className="flex items-center gap-1">

                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        title="View Details"
                                                        aria-label={`View ${allocation.allocation_code}`}
                                                        onClick={() =>
                                                            openModal('view', allocation)
                                                        }
                                                    >
                                                        <Eye size={16}/>
                                                    </Button>

                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        title="Release Materials"
                                                        aria-label={`Release ${allocation.allocation_code}`}
                                                        disabled={
                                                            !allocation.permissions.can_release
                                                        }
                                                        onClick={() =>
                                                            openModal('release', allocation)
                                                        }
                                                    >
                                                        <PackageMinus size={16}/>
                                                    </Button>

                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        title="Cancel Reservation"
                                                        aria-label={`Cancel ${allocation.allocation_code}`}
                                                        disabled={
                                                            !allocation.permissions.can_cancel
                                                        }
                                                        onClick={() =>
                                                            openModal('cancel', allocation)
                                                        }
                                                    >
                                                        <Ban size={16}/>
                                                    </Button>

                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        title="Transaction History"
                                                        aria-label={`History of ${allocation.allocation_code}`}
                                                        onClick={() =>
                                                            openModal('history', allocation)
                                                        }
                                                    >
                                                        <History size={16}/>
                                                    </Button>

                                                </div>

                                            </td>

                                        </tr>
                                    );
                                })}

                                {!allocations.data.length && (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="px-4 py-16 text-center"
                                        >

                                            <PackageCheck
                                                size={36}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                {hasFilters
                                                    ? 'No matching allocations'
                                                    : 'No material allocations yet'}
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Allocated materials from
                                                confirmed requisitions
                                                will appear here.
                                            </p>

                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="mt-4"
                                                asChild
                                            >
                                                <Link href="/warehouseman/requisitions">
                                                    View Material Requisitions
                                                </Link>
                                            </Button>

                                        </td>
                                    </tr>
                                )}

                            </tbody>

                        </table>

                    </div>

                    {/* PAGINATION */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">

                        <p className="text-xs text-muted-foreground">
                            Showing {allocations.from ?? 0}
                            {'–'}
                            {allocations.to ?? 0}
                            {' of '}
                            {allocations.total} allocations
                        </p>

                        <div className="flex items-center gap-2">

                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Previous page"
                                disabled={
                                    loading ||
                                    allocations.current_page <= 1
                                }
                                onClick={() =>
                                    applyFilters(
                                        {},
                                        allocations.current_page - 1
                                    )
                                }
                            >
                                <ChevronLeft size={16}/>
                            </Button>

                            <span className="text-xs text-muted-foreground">
                                Page {allocations.current_page}
                                {' of '}
                                {allocations.last_page}
                            </span>

                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Next page"
                                disabled={
                                    loading ||
                                    allocations.current_page >=
                                        allocations.last_page
                                }
                                onClick={() =>
                                    applyFilters(
                                        {},
                                        allocations.current_page + 1
                                    )
                                }
                            >
                                <ChevronRight size={16}/>
                            </Button>

                        </div>

                    </div>

                </section>

                {/* ALLOCATION MODAL */}

                {modal && selected && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="allocation-modal-title"
                            className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border bg-background shadow-xl ${
                                modal === 'history'
                                    ? 'max-w-5xl'
                                    : 'max-w-xl'
                            }`}
                        >

                            <header className="flex items-start justify-between gap-3 border-b p-5">

                                <div>
                                    <h2
                                        id="allocation-modal-title"
                                        className="text-lg font-semibold"
                                    >
                                        {modalTitles[modal]}
                                    </h2>

                                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                                        {selected.allocation_code}
                                    </p>
                                </div>

                                <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={processing}
                                    aria-label="Close dialog"
                                    onClick={closeModal}
                                >
                                    <X size={18}/>
                                </Button>

                            </header>

                            <form onSubmit={submitTransaction}>

                                <div className="space-y-4 p-5">

                                    {/* MATERIAL INFORMATION */}

                                    <div className="rounded-md border bg-muted/30 p-3">

                                        <p className="font-mono text-xs text-muted-foreground">
                                            {selected.inventory.material.material_code}
                                        </p>

                                        <p className="mt-1 text-sm font-medium">
                                            {selected.inventory.material.description}
                                        </p>

                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {selected.requisition_item?.requisition?.project?.project_name ?? '—'}
                                        </p>

                                        <div className="mt-2">
                                            <StatusBadge status={selected.status}/>
                                        </div>

                                    </div>

                                    {/* QUANTITY SUMMARY */}

                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

                                        <QuantityCard
                                            label="Allocated"
                                            value={selected.allocated_quantity}
                                        />

                                        <QuantityCard
                                            label="Released"
                                            value={selected.released_quantity}
                                        />

                                        <QuantityCard
                                            label="Cancelled"
                                            value={selected.cancelled_quantity}
                                        />

                                        <QuantityCard
                                            label="Remaining"
                                            value={selected.remaining_quantity}
                                        />

                                    </div>

                                    {loadingDetails && (
                                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <Loader2
                                                size={15}
                                                className="animate-spin"
                                            />

                                            Loading current allocation...
                                        </p>
                                    )}

                                    {/* ALLOCATION DETAILS */}

                                    {modal === 'view' && (
                                        <div className="grid gap-3 sm:grid-cols-2">

                                            <Info
                                                label="Allocated By"
                                                value={selected.allocator?.name}
                                            />

                                            <Info
                                                label="Allocated On"
                                                value={formatDate(selected.allocated_at)}
                                            />

                                            <Info
                                                label="Last Released By"
                                                value={selected.releaser?.name}
                                            />

                                            <Info
                                                label="Last Released On"
                                                value={formatDate(selected.released_at)}
                                            />

                                            <Info
                                                label="Last Cancelled By"
                                                value={selected.canceller?.name}
                                            />

                                            <Info
                                                label="Last Cancelled On"
                                                value={formatDate(selected.cancelled_at)}
                                            />

                                            <Info
                                                label="Storage Location"
                                                value={selected.inventory.storage_location}
                                            />

                                            <Info
                                                label="Unit"
                                                value={selected.inventory.material.unit}
                                            />

                                            <div className="sm:col-span-2">
                                                <Info
                                                    label="Allocation Remarks"
                                                    value={selected.remarks}
                                                />
                                            </div>

                                            {selected.cancellation_reason && (
                                                <div className="sm:col-span-2">
                                                    <Info
                                                        label="Cancellation Reason"
                                                        value={selected.cancellation_reason}
                                                    />
                                                </div>
                                            )}

                                        </div>
                                    )}

                                    {/* TRANSACTION FORM */}

                                    {isTransaction && (
                                        <>

                                            <div className="space-y-2">

                                                <label
                                                    htmlFor="transaction-quantity"
                                                    className="text-xs font-medium"
                                                >
                                                    {modal === 'release'
                                                        ? 'Quantity to Release'
                                                        : 'Quantity to Cancel'}

                                                    {' '}
                                                    ({selected.inventory.material.unit}) *
                                                </label>

                                                <Input
                                                    id="transaction-quantity"
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={quantity}
                                                    disabled={
                                                        processing ||
                                                        loadingDetails ||
                                                        !detailsReady
                                                    }
                                                    onChange={event =>
                                                        setQuantity(event.target.value)
                                                    }
                                                />

                                                <div className="flex items-center justify-between">

                                                    <p className="text-xs text-muted-foreground">
                                                        Maximum: {formatQuantity(selected.remaining_quantity)}
                                                    </p>

                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        disabled={
                                                            processing ||
                                                            loadingDetails ||
                                                            !detailsReady
                                                        }
                                                        onClick={() =>
                                                            setQuantity(
                                                                formatQuantity(
                                                                    selected.remaining_quantity
                                                                )
                                                            )
                                                        }
                                                    >
                                                        Use Maximum
                                                    </Button>

                                                </div>

                                            </div>

                                            {modal === 'release' ? (
                                                <div className="space-y-2">

                                                    <label
                                                        htmlFor="release-remarks"
                                                        className="text-xs font-medium"
                                                    >
                                                        Release Remarks (Optional)
                                                    </label>

                                                    <textarea
                                                        id="release-remarks"
                                                        rows={3}
                                                        maxLength={2000}
                                                        value={remarks}
                                                        disabled={processing}
                                                        onChange={event =>
                                                            setRemarks(event.target.value)
                                                        }
                                                        placeholder="Receiving personnel, release reference or instructions..."
                                                        className="w-full rounded-md border border-input bg-background p-3 text-sm"
                                                    />

                                                </div>
                                            ) : (
                                                <div className="space-y-2">

                                                    <label
                                                        htmlFor="cancellation-reason"
                                                        className="text-xs font-medium"
                                                    >
                                                        Cancellation Reason *
                                                    </label>

                                                    <textarea
                                                        id="cancellation-reason"
                                                        rows={3}
                                                        maxLength={2000}
                                                        value={reason}
                                                        disabled={processing}
                                                        onChange={event =>
                                                            setReason(event.target.value)
                                                        }
                                                        placeholder="Explain why this reservation is being cancelled..."
                                                        className="w-full rounded-md border border-input bg-background p-3 text-sm"
                                                    />

                                                </div>
                                            )}

                                            {/* TRANSACTION NOTICE */}

                                            <div className="flex items-start gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3">

                                                <AlertCircle
                                                    size={17}
                                                    className="mt-0.5 shrink-0 text-amber-600"
                                                />

                                                <p className="text-xs text-muted-foreground">
                                                    {modal === 'release'
                                                        ? 'Releasing materials deducts physical and reserved stock. Confirm only when the materials are physically issued.'
                                                        : 'Cancelling a reservation returns reserved stock to available inventory. The requisition will require another availability review.'}
                                                </p>

                                            </div>

                                            {detailsReady && !canSubmit && (
                                                <p className="text-xs text-amber-600 dark:text-amber-400">
                                                    This action is not currently
                                                    permitted for the project
                                                    or requisition status.
                                                </p>
                                            )}

                                        </>
                                    )}

                                    {/* TRANSACTION HISTORY */}

                                    {modal === 'history' && (
                                        <div className="overflow-x-auto rounded-md border">

                                            <table className="w-full text-left text-xs">

                                                <thead className="border-b bg-muted/50">

                                                    <tr>
                                                        {[
                                                            'Transaction',
                                                            'Type',
                                                            'Quantity',
                                                            'On Hand',
                                                            'Reserved',
                                                            'Performed By',
                                                        ].map(heading => (
                                                            <th
                                                                key={heading}
                                                                className="whitespace-nowrap px-3 py-3 font-medium"
                                                            >
                                                                {heading}
                                                            </th>
                                                        ))}
                                                    </tr>

                                                </thead>

                                                <tbody className="divide-y">

                                                    {movements.map(movement => (
                                                        <tr key={movement.id}>

                                                            <td className="min-w-[150px] px-3 py-3">

                                                                <p className="font-medium">
                                                                    {movement.movement_code}
                                                                </p>

                                                                <p className="mt-1 text-muted-foreground">
                                                                    {formatDate(movement.performed_at)}
                                                                </p>

                                                                {movement.remarks && (
                                                                    <p className="mt-1 text-muted-foreground">
                                                                        {movement.remarks}
                                                                    </p>
                                                                )}

                                                            </td>

                                                            <td className="px-3 py-3">
                                                                {movement.movement_label}
                                                            </td>

                                                            <td className="px-3 py-3">
                                                                {formatQuantity(movement.quantity)}
                                                            </td>

                                                            <td className="whitespace-nowrap px-3 py-3">
                                                                {formatQuantity(movement.on_hand_before)}
                                                                {' → '}
                                                                {formatQuantity(movement.on_hand_after)}
                                                            </td>

                                                            <td className="whitespace-nowrap px-3 py-3">
                                                                {formatQuantity(movement.reserved_before)}
                                                                {' → '}
                                                                {formatQuantity(movement.reserved_after)}
                                                            </td>

                                                            <td className="px-3 py-3">
                                                                {movement.performer?.name ?? '—'}
                                                            </td>

                                                        </tr>
                                                    ))}

                                                    {!movements.length &&
                                                        detailsReady && (
                                                            <tr>
                                                                <td
                                                                    colSpan={6}
                                                                    className="p-10 text-center text-muted-foreground"
                                                                >
                                                                    No transactions recorded.
                                                                </td>
                                                            </tr>
                                                        )}

                                                </tbody>

                                            </table>

                                        </div>
                                    )}

                                    {/* VALIDATION ERRORS */}

                                    {Object.keys(errors).length > 0 && (
                                        <div
                                            role="alert"
                                            className="space-y-1 rounded-md border border-red-500/20 bg-red-500/5 p-3"
                                        >
                                            {Object.entries(errors).map(
                                                ([field, message]) => (
                                                    <p
                                                        key={field}
                                                        className="text-xs text-red-600 dark:text-red-400"
                                                    >
                                                        {String(message)}
                                                    </p>
                                                )
                                            )}
                                        </div>
                                    )}

                                </div>

                                {/* MODAL FOOTER */}

                                <footer className="flex justify-end gap-2 border-t p-4">

                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={processing}
                                        onClick={closeModal}
                                    >
                                        {isTransaction ? 'Back' : 'Close'}
                                    </Button>

                                    {isTransaction && (
                                        <Button
                                            type="submit"
                                            variant={
                                                modal === 'cancel'
                                                    ? 'destructive'
                                                    : 'default'
                                            }
                                            disabled={
                                                processing ||
                                                loadingDetails ||
                                                !canSubmit
                                            }
                                        >
                                            {processing
                                                ? 'Processing...'
                                                : modal === 'release'
                                                    ? 'Confirm Release'
                                                    : 'Confirm Cancellation'}
                                        </Button>
                                    )}

                                </footer>

                            </form>

                        </section>

                    </div>
                )}

            </main>
        </>
    );
}

// ==========================================
// SHARED COMPONENTS
// ==========================================

function StatusBadge({ status }: { status: string }) {
    return (
        <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
            statusStyles[status] ??
            'border-border bg-muted text-muted-foreground'
        }`}>
            {statusLabels[status] ?? formatLabel(status)}
        </span>
    );
}

function QuantityCard({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-md border bg-muted/30 p-3">

            <p className="text-[11px] text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 text-lg font-semibold tabular-nums">
                {formatQuantity(value)}
            </p>

        </div>
    );
}

function Info({
    label,
    value,
}: {
    label: string;
    value?: string | null;
}) {
    return (
        <div className="rounded-md border bg-muted/30 p-3">

            <p className="text-xs text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
                {value || '—'}
            </p>

        </div>
    );
}
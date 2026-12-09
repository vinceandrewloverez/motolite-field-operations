import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import {
    ArrowLeft,
    ArrowDown,
    Eye,
    ChevronLeft,
    ChevronRight,
    ArrowUp,
    ClipboardList,
    ClipboardCheck,
    Package,
    PackageCheck,
    PackageSearch,
    AlertCircle,
    CheckCircle2,
    Clock,
    Search,
    RefreshCw,
    X,
    Lock,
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

type User = {
    id: number;
    name: string;
};

type Inventory = {
    id: number;
    on_hand_quantity: string;
    reserved_quantity: string;
    available_quantity: string;
    storage_location: string | null;
    stock_status: string;
};

type Allocation = {
    id: number;
    allocation_code: string;
    allocated_quantity: string;
    released_quantity: string;
    cancelled_quantity: string;
    remaining_quantity: string;
    status: string;
};

type RequisitionItem = {
    id: number;
    material_id: number | null;
    project_bom_item_id: number;
    material_code: string | null;
    description: string;
    unit: string;

    bom_quantity: string;
    requested_quantity: string;
    available_quantity: string | null;
    allocated_quantity: string;
    remaining_quantity: string;

    is_verified: boolean;
    is_manual_pr: boolean;
    validation_status: string;
    availability_status: string;

    remarks: string | null;
    warehouse_remarks: string | null;

    inventory: Inventory | null;
    stock_recorded: boolean;
    allocations: Allocation[];
};

type Requisition = {
    id: number;
    requisition_code: string;
    status: string;
    required_date: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    allocated_at: string | null;
    remarks: string | null;
    warehouse_remarks: string | null;

    project: Project;
    requester: User | null;
    reviewer: User | null;
};

type Permissions = {
    can_start_review: boolean;
    can_check_availability: boolean;
    can_allocate: boolean;
    can_revalidate: boolean;
};

type PageProps = {
    requisition: Requisition;
    items: RequisitionItem[];
    permissions: Permissions;
    errors?: Record<string, string>;
};

type StockCheck =
    | 'sufficient'
    | 'partial'
    | 'unavailable'
    | 'not_recorded'
    | 'requires_review'
    | 'fully_allocated';

// ==========================================
// CONFIGURATION
// ==========================================

const baseUrl = '/warehouseman/requisitions';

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

const stockCheckLabels: Record<StockCheck, string> = {
    sufficient: 'Sufficient',
    partial: 'Partial Stock',
    unavailable: 'Unavailable',
    not_recorded: 'Stock Not Recorded',
    requires_review: 'Requires Review',
    fully_allocated: 'Fully Allocated',
};

const stockCheckStyles: Record<StockCheck, string> = {
    sufficient:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    partial:
        'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

    unavailable:
        'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400',

    not_recorded:
        'border-border bg-muted text-muted-foreground',

    requires_review:
        'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

    fully_allocated:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
};

// ==========================================
// FORMATTERS
// ==========================================

function formatLabel(value?: string | null) {
    if (!value) return '—';

    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function formatQuantity(value?: string | number | null) {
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

    if (Number.isNaN(date.getTime())) return '—';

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

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
    });
}

// ==========================================
// EXACT DECIMAL QUANTITY HELPERS
// ==========================================

function quantityUnits(value: string): bigint {
    const [whole, fraction = ''] = value.split('.');

    return BigInt(whole || '0') * BigInt(10000)
        + BigInt(fraction.padEnd(4, '0').slice(0, 4));
}

function unitsToQuantity(value: bigint): string {
    const whole = value / BigInt(10000);
    const fraction = value % BigInt(10000);

    return formatQuantity(
        `${whole}.${fraction.toString().padStart(4, '0')}`
    );
}

// ==========================================
// GROUPED STOCK COMPARISON
// ==========================================

function buildStockChecks(items: RequisitionItem[]) {
    const remainingByMaterial = new Map<number, bigint>();

    // Combine remaining requirements for duplicate
    // material codes within the same requisition.

    for (const item of items) {
        if (
            !item.material_id ||
            !item.is_verified ||
            item.is_manual_pr
        ) {
            continue;
        }

        const remaining = quantityUnits(
            item.remaining_quantity
        );

        remainingByMaterial.set(
            item.material_id,
            (remainingByMaterial.get(item.material_id)
                ?? BigInt(0)) + remaining
        );
    }

    return items.map(item => {
        const remaining = quantityUnits(
            item.remaining_quantity
        );

        let stockCheck: StockCheck;
        let shortage: string | null = null;

        const combinedRequirement = item.material_id
            ? remainingByMaterial.get(item.material_id)
                ?? remaining
            : remaining;

        if (remaining <= BigInt(0)) {
            stockCheck = 'fully_allocated';
            shortage = '0';
        } else if (
            !item.is_verified ||
            item.is_manual_pr ||
            !item.material_id
        ) {
            stockCheck = 'requires_review';
        } else if (!item.inventory) {
            stockCheck = 'not_recorded';
        } else {
            const available = quantityUnits(
                item.inventory.available_quantity
            );

            const difference =
                combinedRequirement - available;

            shortage = unitsToQuantity(
                difference > BigInt(0)
                    ? difference
                    : BigInt(0)
            );

            if (available >= combinedRequirement) {
                stockCheck = 'sufficient';
            } else if (available > BigInt(0)) {
                stockCheck = 'partial';
            } else {
                stockCheck = 'unavailable';
            }
        }

        return {
            ...item,
            stock_check: stockCheck,
            grouped_shortage: shortage,
            grouped_requirement:
                unitsToQuantity(combinedRequirement),
            duplicate_material:
                items.filter(other =>
                    other.material_id !== null &&
                    other.material_id === item.material_id
                ).length > 1,
        };
    });
}

// ==========================================
// REQUISITION DETAILS PAGE
// ==========================================

export default function WarehousemanRequisitionShow() {
    const {
        requisition,
        items = [],
        permissions,
        errors = {},
    } = usePage<PageProps>().props;

    const url = `${baseUrl}/${requisition.id}`;

    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const [detailId, setDetailId] = useState<number | null>(null);
    const [action, setAction] = useState<'revalidate' | 'allocate' | null>(null);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [processing, setProcessing] = useState(false);
    const [confirmReview, setConfirmReview] = useState(false);

    const [confirmAvailability, setConfirmAvailability] = useState(false);

    const [warehouseRemarks, setWarehouseRemarks] = useState(
        requisition.warehouse_remarks ?? ''
    );

    const checkedItems = buildStockChecks(items);

    const sufficientCount = checkedItems.filter(
        item => item.stock_check === 'sufficient'
    ).length;

    const shortageCount = checkedItems.filter(
        item => [
            'partial',
            'unavailable',
        ].includes(item.stock_check)
    ).length;

    const unrecordedCount = checkedItems.filter(
        item => item.stock_check === 'not_recorded'
    ).length;

    const reviewCount = checkedItems.filter(
        item => item.stock_check === 'requires_review'
    ).length;

    const allocatedCount = checkedItems.filter(
        item => item.stock_check === 'fully_allocated'
    ).length;

    const filteredItems = checkedItems.filter(item => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            item.material_code,
            item.description,
            item.unit,
            item.inventory?.storage_location,
        ].some(value =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        const matchesFilter =
            filter === 'all'
            || item.stock_check === filter
            || (
                filter === 'shortages' &&
                ['partial', 'unavailable'].includes(
                    item.stock_check
                )
            );

        return matchesSearch && matchesFilter;
    });

    const totalPages = Math.max(1, Math.ceil(filteredItems.length / perPage));
    const currentPage = Math.min(page, totalPages);
    const visibleItems = filteredItems.slice((currentPage - 1) * perPage, currentPage * perPage);
    const detail = checkedItems.find(item => item.id === detailId);
    function submitAction() {
        if (!action || processing) return;
        router.post(`${url}/${action}`, action === 'allocate' ? { confirmed: true } : {}, {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onSuccess: () => setAction(null),
            onFinish: () => setProcessing(false),
        });
    }
    const isClosed = [
        'allocated',
        'cancelled',
    ].includes(requisition.status);

    const hasFilters =
        search !== '' || filter !== 'all';

    function clearFilters() {
        setPage(1);
        setSearch('');
        setFilter('all');
    }

    // ======================================
    // START WAREHOUSE REVIEW
    // ======================================

    function startReview() {
        if (
            processing ||
            !permissions.can_start_review
        ) return;

        router.post(
            `${url}/start-review`,
            {},
            {
                preserveScroll: true,

                onStart: () => setProcessing(true),

                onSuccess: () =>
                    setConfirmReview(false),

                onFinish: () =>
                    setProcessing(false),
            }
        );
    }

    function submitAvailability() {
    if (
        processing ||
        !permissions.can_check_availability
    ) return;

    router.post(
        `${url}/confirm-availability`,
        {
            remarks: warehouseRemarks.trim(),
        },
        {
            preserveScroll: true,

            onStart: () => setProcessing(true),

            onSuccess: () => {
                setConfirmAvailability(false);
            },

            onFinish: () => setProcessing(false),
        }
    );
}

    function refresh() {
        if (processing) return;

        router.reload({
            onStart: () => setProcessing(true),
            onFinish: () => setProcessing(false),
        });
    }

    return (
        <>
            <Head title={requisition.requisition_code} />

            <main id="requisition-top" className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* BACK NAVIGATION */}

                <Button variant="ghost" size="sm" asChild>
                    <Link href={baseUrl}>
                        <ArrowLeft size={16}/>
                        Back to Material Requisitions
                    </Link>
                </Button>

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-start justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Warehouse Inventory
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            {requisition.requisition_code}
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Material Requisition Details
                        </p>
                    </div>

                    <div className="flex items-center gap-2">

                        <StatusBadge
                            status={requisition.status}
                        />

                        <Button
                            variant="outline"
                            size="sm"
                            disabled={processing}
                            onClick={refresh}
                        >
                            <RefreshCw
                                size={15}
                                className={
                                    processing
                                        ? 'animate-spin'
                                        : ''
                                }
                            />
                            Refresh
                        </Button>

                    </div>

                </header>

                {/* PROJECT INFORMATION */}

                <section className="rounded-lg border bg-card p-4">

                    <div className="flex flex-wrap items-start justify-between gap-3">

                        <div>
                            <p className="font-mono text-xs text-muted-foreground">
                                {requisition.project.project_code}
                            </p>

                            <h2 className="mt-1 text-base font-semibold">
                                {requisition.project.project_name}
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                {formatLabel(
                                    requisition.project.current_stage
                                )}
                            </p>
                        </div>

                        <StatusBadge
                            status={requisition.project.status}
                        />

                    </div>

                    <div className="mt-4 grid gap-4 border-t pt-4 sm:grid-cols-2 xl:grid-cols-4">

                        <Info
                            label="Requested By"
                            value={requisition.requester?.name}
                        />

                        <Info
                            label="Required Date"
                            value={formatDate(
                                requisition.required_date
                            )}
                        />

                        <Info
                            label="Submitted On"
                            value={formatDateTime(
                                requisition.submitted_at
                            )}
                        />

                        <Info
                            label="Warehouse Reviewer"
                            value={requisition.reviewer?.name}
                        />

                        <Info
                            label="Reviewed On"
                            value={formatDateTime(
                                requisition.reviewed_at
                            )}
                        />

                        <Info
                            label="Allocated On"
                            value={formatDateTime(
                                requisition.allocated_at
                            )}
                        />

                        <Info
                            label="Project Status"
                            value={formatLabel(
                                requisition.project.status
                            )}
                        />

                        <Info
                            label="Current Stage"
                            value={formatLabel(
                                requisition.project.current_stage
                            )}
                        />

                    </div>

                </section>

                {/* REVIEW STATUS */}

                {permissions.can_start_review && (
                    <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-500/20 bg-blue-500/5 p-4">

                        <div className="flex items-start gap-3">

                            <ClipboardList
                                size={20}
                                className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400"
                            />

                            <div>
                                <h2 className="text-sm font-medium">
                                    Awaiting Warehouse Review
                                </h2>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Start reviewing this material
                                    requisition to begin warehouse processing.
                                </p>
                            </div>

                        </div>

                        <Button
                            disabled={processing}
                            onClick={() =>
                                setConfirmReview(true)
                            }
                        >
                            <ClipboardCheck size={16}/>
                            Start Review
                        </Button>

                    </section>
                )}

                {/* STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-6">

                    <StatCard
                        title="Requested Items"
                        value={items.length}
                        icon={ClipboardList}
                    />

                    <StatCard
                        title="Sufficient Stock"
                        value={sufficientCount}
                        icon={PackageCheck}
                        color="text-emerald-600 dark:text-emerald-400"
                    />

                    <StatCard
                        title="With Shortages"
                        value={shortageCount}
                        icon={PackageSearch}
                        color="text-amber-600 dark:text-amber-400"
                    />

                    <StatCard
                        title="Stock Not Recorded"
                        value={unrecordedCount}
                        icon={Package}
                    />

                    <StatCard title="Requires Review" value={reviewCount} icon={AlertCircle} color="text-amber-600"/>
                    <StatCard
                        title="Fully Allocated"
                        value={allocatedCount}
                        icon={CheckCircle2}
                        color="text-emerald-600 dark:text-emerald-400"
                    />

                </section>

                {/* MATERIAL AVAILABILITY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <PackageSearch
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Material Availability
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Compare remaining material requirements
                                against current warehouse stock.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs">
                            {items.length} material items
                        </span>

                    </div>

                    {/* SEARCH AND FILTERS */}

                    <div className="flex flex-wrap items-center gap-2 border-b p-4">

                        <div className="relative min-w-[220px] flex-1">

                            <Search
                                size={16}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                            />

                            <Input
                                aria-label="Search materials"
                                placeholder="Search material code, description or location..."
                                className="pl-9"
                                value={search}
                                onChange={event =>
                                    { setSearch(event.target.value); setPage(1); }
                                }
                            />

                        </div>

                        <select
                            aria-label="Stock availability"
                            value={filter}
                            onChange={event =>
                                { setFilter(event.target.value); setPage(1); }
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">
                                All Materials
                            </option>

                            <option value="shortages">
                                With Shortages
                            </option>

                            {Object.entries(stockCheckLabels).map(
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

                        {hasFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearFilters}
                            >
                                <X size={14}/>
                                Clear
                            </Button>
                        )}

                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-b px-4 py-2">
                    <select aria-label="Items per page" value={perPage} onChange={e => { setPerPage(Number(e.target.value)); setPage(1); }} className="h-9 rounded-md border bg-background px-2 text-xs">{[25,50,100].map(n => <option key={n} value={n}>{n} per page</option>)}</select>
                    {permissions.can_revalidate && <Button variant="outline" size="sm" disabled={processing} onClick={() => setAction('revalidate')}><RefreshCw size={15}/> Revalidate Materials</Button>}
                    {permissions.can_check_availability && <Button size="sm" disabled={processing} onClick={() => setConfirmAvailability(true)}>Confirm Availability</Button>}
                    {permissions.can_allocate && <Button size="sm" disabled={processing} onClick={() => setAction('allocate')}>Allocate Materials</Button>}
                    <Button type="button" variant="outline" size="sm"
                        onClick={() => document.getElementById('requisition-actions')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                        <ArrowDown size={15}/> Go to Actions
                    </Button>
                </div>

                {/* MATERIAL TABLE */}

                    <div className="overflow-x-auto">

                        <table className="w-full text-left text-xs">

                            <thead className="border-b bg-muted/50 text-muted-foreground">

                                <tr>
                                    {[
                                        'Material Code', 'Description', 'Requested', 'Unit', 'Available', 'Status', 'Actions',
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

                                {visibleItems.map(item => (
                                    <tr key={item.id} className="hover:bg-muted/30">
                                        <td className="px-3 py-3 font-mono whitespace-nowrap">{item.material_code || 'Missing Code'}</td>
                                        <td className="min-w-[220px] px-3 py-3 font-medium">{item.description}</td>
                                        <td className="px-3 py-3 tabular-nums">{formatQuantity(item.requested_quantity)}</td>
                                        <td className="px-3 py-3">{item.unit}</td>
                                        <td className="px-3 py-3 tabular-nums">{formatQuantity(item.inventory?.available_quantity)}</td>
                                        <td className="px-3 py-3"><StockCheckBadge status={item.stock_check}/>{item.stock_check === 'requires_review' && <p className="mt-1 text-muted-foreground">{formatLabel(item.validation_status)}</p>}</td>
                                        <td className="px-3 py-3"><Button variant="ghost" size="icon" title="View material details" aria-label="View material details" onClick={() => setDetailId(item.id)}><Eye size={16}/></Button></td>
                                    </tr>
                                ))}

                                {!filteredItems.length && (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-14 text-center"
                                        >
                                            <PackageSearch
                                                size={32}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                No matching materials
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Try adjusting your search or filters.
                                            </p>
                                        </td>
                                    </tr>
                                )}

                            </tbody>

                        </table>

                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">

                        <span>
                            Showing {filteredItems.length ? (currentPage - 1) * perPage + 1 : 0}–{Math.min(currentPage * perPage, filteredItems.length)} of {filteredItems.length} matching materials
                        </span>

                        <span>
                            <Button variant="ghost" size="icon" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16}/></Button> Page {currentPage} of {totalPages} <Button variant="ghost" size="icon" aria-label="Next page" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16}/></Button>
                        </span>

                    </div>

                </section>

                {/* AVAILABILITY NOTICE */}

                {!isClosed && (
                    <section className="flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">

                        <AlertCircle
                            size={18}
                            className="mt-0.5 shrink-0 text-amber-600"
                        />

                        <div>
                            <h2 className="text-sm font-medium">
                                Preliminary Stock Comparison
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                The displayed quantities reflect the current
                                inventory snapshot. They do not reserve
                                stock or constitute an official warehouse
                                availability confirmation.
                            </p>

                            {unrecordedCount > 0 && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {unrecordedCount} material items have
                                    no registered inventory balance.
                                </p>
                            )}

                            {reviewCount > 0 && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {reviewCount} material items require
                                    verification or procurement review.
                                </p>
                            )}

                        </div>

                    </section>
                )}

                {/* ALLOCATION HISTORY */}

                {items.some(item => item.allocations?.length > 0) && (
                    <section className="overflow-hidden rounded-lg border bg-card">

                        <div className="border-b p-4">

                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <PackageCheck size={17}/>
                                Material Allocations
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Reserved and released materials
                                associated with this requisition.
                            </p>

                        </div>

                        <div className="overflow-x-auto">

                            <table className="w-full text-left text-xs">

                                <thead className="border-b bg-muted/50 text-muted-foreground">
                                    <tr>
                                        {[
                                            'Allocation',
                                            'Material',
                                            'Allocated',
                                            'Released',
                                            'Cancelled',
                                            'Remaining',
                                            'Status',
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

                                    {items.flatMap(item =>
                                        (item.allocations ?? []).map(
                                            allocation => (
                                                <tr key={allocation.id}>

                                                    <td className="px-3 py-3 font-medium">
                                                        {allocation.allocation_code}
                                                    </td>

                                                    <td className="min-w-[200px] px-3 py-3">
                                                        {item.description}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {formatQuantity(
                                                            allocation.allocated_quantity
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {formatQuantity(
                                                            allocation.released_quantity
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {formatQuantity(
                                                            allocation.cancelled_quantity
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {formatQuantity(
                                                            allocation.remaining_quantity
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <StatusBadge
                                                            status={allocation.status}
                                                        />
                                                    </td>

                                                </tr>
                                            )
                                        )
                                    )}

                                </tbody>

                            </table>

                        </div>

                    </section>
                )}

                {/* REMARKS */}

                <section className="space-y-4 rounded-lg border bg-card p-4">

                    <div>
                        <h2 className="text-sm font-semibold">
                            Planner Remarks
                        </h2>

                        <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                            {requisition.remarks || 'No remarks provided.'}
                        </p>
                    </div>

                    <div className="border-t pt-4">
                        <h2 className="text-sm font-semibold">
                            Warehouse Remarks
                        </h2>

                        <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                            {requisition.warehouse_remarks
                                || 'No warehouse remarks yet.'}
                        </p>
                    </div>

                </section>

                {/* WORKFLOW ACTIONS */}

                <footer id="requisition-actions" className="scroll-mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">

                    <Button variant="outline" asChild>
                        <Link href={baseUrl}>
                            <ArrowLeft size={15}/>
                            Back to Requisitions
                        </Link>
                    </Button>

                    {permissions.can_start_review && (
                        <Button
                            disabled={processing}
                            onClick={() =>
                                setConfirmReview(true)
                            }
                        >
                            <ClipboardCheck size={16}/>
                            Start Review
                        </Button>
                    )}

{permissions.can_check_availability && (
    <Button
        disabled={processing}
        onClick={() => {
            setWarehouseRemarks(
                requisition.warehouse_remarks ?? ''
            );

            setConfirmAvailability(true);
        }}
    >
        <PackageSearch size={16}/>

        {requisition.reviewed_at
            ? 'Recheck Availability'
            : 'Confirm Availability'}
    </Button>
)}

                    {isClosed && (
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Lock size={15}/>
                            Requisition review closed
                        </span>
                    )}

                    <Button type="button" variant="ghost" size="sm"
                        onClick={() => document.getElementById('requisition-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                        <ArrowUp size={15}/> Back to Top
                    </Button>
                </footer>

                {/* SERVER VALIDATION ERRORS */}

                {Object.keys(errors).length > 0 && (
                    <div
                        role="alert"
                        className="space-y-1 rounded-lg border border-red-500/20 bg-red-500/5 p-4"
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

                {/* START REVIEW CONFIRMATION */}

                {confirmReview && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="review-title"
                            className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5 shadow-xl"
                        >

                            <div className="flex items-start gap-3">

                                <ClipboardCheck
                                    size={22}
                                    className="mt-1 shrink-0 text-muted-foreground"
                                />

                                <div>
                                    <h2
                                        id="review-title"
                                        className="text-lg font-semibold"
                                    >
                                        Start Warehouse Review
                                    </h2>

                                    <p className="mt-2 text-sm text-muted-foreground">
                                        Begin reviewing
                                        {' '}
                                        {requisition.requisition_code}?
                                        You will be recorded as the
                                        warehouse reviewer.
                                    </p>
                                </div>

                            </div>

                            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                                Starting a review does not reserve
                                or deduct any inventory quantities.
                            </div>

                            {Object.entries(errors).map(
                                ([field, message]) => (
                                    <p
                                        key={field}
                                        className="text-xs text-red-600"
                                    >
                                        {String(message)}
                                    </p>
                                )
                            )}

                            <div className="flex justify-end gap-2">

                                <Button
                                    variant="outline"
                                    disabled={processing}
                                    onClick={() =>
                                        setConfirmReview(false)
                                    }
                                >
                                    Cancel
                                </Button>

                                <Button
                                    disabled={processing}
                                    onClick={startReview}
                                >
                                    {processing
                                        ? 'Processing...'
                                        : 'Confirm Review'}
                                </Button>

                            </div>

                        </section>

                    </div>
                )}

                {/* AVAILABILITY CONFIRMATION MODAL */}

{confirmAvailability && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

        <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="availability-title"
            className="w-full max-w-lg space-y-4 rounded-xl border bg-background p-5 shadow-xl"
        >

            <div className="flex items-start gap-3">

                <PackageSearch
                    size={22}
                    className="mt-1 shrink-0 text-muted-foreground"
                />

                <div>
                    <h2
                        id="availability-title"
                        className="text-lg font-semibold"
                    >
                        Confirm Material Availability
                    </h2>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Confirm current warehouse availability for
                        {' '}
                        {requisition.requisition_code}.
                    </p>
                </div>

            </div>

            {/* AVAILABILITY SUMMARY */}

            <div className="grid grid-cols-2 gap-3">

                <div className="rounded-md border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                        Sufficient Stock
                    </p>

                    <p className="mt-1 text-xl font-semibold text-emerald-600">
                        {sufficientCount}
                    </p>
                </div>

                <div className="rounded-md border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                        With Shortages
                    </p>

                    <p className="mt-1 text-xl font-semibold text-amber-600">
                        {shortageCount}
                    </p>
                </div>

                <div className="rounded-md border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                        Stock Not Recorded
                    </p>

                    <p className="mt-1 text-xl font-semibold">
                        {unrecordedCount}
                    </p>
                </div>

                <div className="rounded-md border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                        Requires Review
                    </p>

                    <p className="mt-1 text-xl font-semibold text-amber-600">
                        {reviewCount}
                    </p>
                </div>

            </div>

            {/* WAREHOUSE REMARKS */}

            <div className="space-y-2">

                <label
                    htmlFor="warehouse-remarks"
                    className="text-xs font-medium"
                >
                    Warehouse Remarks (Optional)
                </label>

                <textarea
                    id="warehouse-remarks"
                    rows={4}
                    maxLength={2000}
                    disabled={processing}
                    value={warehouseRemarks}
                    onChange={event =>
                        setWarehouseRemarks(
                            event.target.value
                        )
                    }
                    placeholder="Enter stock availability concerns, shortages, or additional instructions..."
                    className="w-full rounded-md border border-input bg-background p-3 text-sm"
                />

            </div>

            {/* INFORMATION NOTICE */}

            <div className="flex items-start gap-2 rounded-md border bg-muted/30 p-3">

                <AlertCircle
                    size={16}
                    className="mt-0.5 shrink-0 text-muted-foreground"
                />

                <p className="text-xs text-muted-foreground">
                    Inventory balances will be revalidated
                    before saving. Confirming availability
                    does not reserve or deduct stock.
                    The results will be visible to the
                    Project Planner.
                </p>

            </div>

            {/* VALIDATION ERRORS */}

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

            {/* ACTIONS */}

            <div className="flex justify-end gap-2">

                <Button
                    variant="outline"
                    disabled={processing}
                    onClick={() =>
                        setConfirmAvailability(false)
                    }
                >
                    Cancel
                </Button>

                <Button
                    disabled={processing}
                    onClick={submitAvailability}
                >
                    <ClipboardCheck size={16}/>

                    {processing
                        ? 'Confirming...'
                        : 'Confirm Availability'}
                </Button>

            </div>

        </section>

    </div>
)}

                {detail && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Material details" className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-auto rounded-xl border bg-background p-5"><h2 className="text-lg font-semibold">{detail.material_code || 'Missing Code'} — {detail.description}</h2><div className="grid grid-cols-2 gap-4">{[['Validation',formatLabel(detail.validation_status)],['Recorded availability',formatLabel(detail.availability_status)],['Requested',detail.requested_quantity],['Allocated',detail.allocated_quantity],['Remaining',detail.remaining_quantity],['On Hand',detail.inventory?.on_hand_quantity],['Reserved',detail.inventory?.reserved_quantity],['Available',detail.inventory?.available_quantity],['Combined shortage',detail.grouped_shortage],['Location',detail.inventory?.storage_location],['Warehouse remarks',detail.warehouse_remarks]].map(([label,value]) => <Info key={label} label={label ?? ''} value={value}/>)}</div><Button variant="outline" onClick={() => setDetailId(null)}>Close</Button></section></div>}
                {action && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Confirm action" className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5"><h2 className="text-lg font-semibold">{action === 'allocate' ? 'Reserve all remaining materials?' : 'Revalidate materials?'}</h2><p className="text-sm text-muted-foreground">{action === 'allocate' ? 'This reserves warehouse stock for the project. It does not physically release stock.' : 'Recheck material specifications against the Material Master. Availability must be confirmed again.'}</p>{Object.entries(errors).map(([k,v]) => <p key={k} className="text-xs text-red-600">{String(v)}</p>)}<div className="flex justify-end gap-2"><Button variant="outline" disabled={processing} onClick={() => setAction(null)}>Cancel</Button><Button disabled={processing} onClick={submitAction}>{processing ? 'Processing...' : 'Confirm'}</Button></div></section></div>}
            </main>
        </>
    );
}

// ==========================================
// SHARED COMPONENTS
// ==========================================

function Info({
    label,
    value,
}: {
    label: string;
    value?: string | null;
}) {
    return (
        <div>
            <p className="text-xs text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 break-words text-sm font-medium">
                {value || '—'}
            </p>
        </div>
    );
}

function StatCard({
    title,
    value,
    icon: Icon,
    color = 'text-muted-foreground',
}: {
    title: string;
    value: number;
    icon: LucideIcon;
    color?: string;
}) {
    return (
        <div className="rounded-lg border bg-card p-4">

            <div className="flex items-center justify-between gap-2">

                <p className="text-xs text-muted-foreground">
                    {title}
                </p>

                <Icon
                    size={17}
                    className={color}
                />

            </div>

            <p className={`mt-3 text-2xl font-semibold tabular-nums ${color}`}>
                {value.toLocaleString('en-PH')}
            </p>

        </div>
    );
}

function StatusBadge({
    status,
}: {
    status: string;
}) {
    return (
        <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
            statusStyles[status]
                ?? 'border-border bg-muted text-muted-foreground'
        }`}>
            {formatLabel(status)}
        </span>
    );
}

function StockCheckBadge({
    status,
}: {
    status: StockCheck;
}) {
    const Icon =
        status === 'sufficient'
        || status === 'fully_allocated'
            ? CheckCircle2
            : status === 'not_recorded'
                ? Clock
                : AlertCircle;

    return (
        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
            stockCheckStyles[status]
        }`}>
            <Icon size={12}/>
            {stockCheckLabels[status]}
        </span>
    );
}
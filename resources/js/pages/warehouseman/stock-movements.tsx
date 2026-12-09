
import { Head } from '@inertiajs/react';
import { useMemo, useState } from 'react';

import {
    History,
    Search,
    X,
    Eye,
    ArrowDownLeft,
    ArrowUpRight,
    ArrowLeftRight,
    SlidersHorizontal,
    ChevronLeft,
    ChevronRight,
    Package,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type MovementType =
    | 'stock_in'
    | 'stock_out'
    | 'adjustment'
    | 'reservation'
    | 'release'
    | 'return'
    | 'cancellation';

type Movement = {
    id: number;
    movement_code: string;
    movement_type: MovementType;
    movement_label: string;
    material_code: string;
    material_description: string;
    unit: string;
    quantity: string;
    on_hand_before: string;
    on_hand_after: string;
    reserved_before: string;
    reserved_after: string;
    available_before: string;
    available_after: string;
    reference_number: string | null;
    project: string | null;
    remarks: string | null;
    performed_at: string;
    performer: {
        id: number;
        name: string;
    } | null;
};

// ==========================================
// FRONTEND PREVIEW DATA
// ==========================================

const movements: Movement[] = [
    {
        id: 1,
        movement_code: 'SM-2026-001',
        movement_type: 'stock_in',
        movement_label: 'Stock In',
        material_code: 'MAT-001',
        material_description: 'Solar Panel 550W',
        unit: 'PCS',
        quantity: '50',
        on_hand_before: '100',
        on_hand_after: '150',
        reserved_before: '20',
        reserved_after: '20',
        available_before: '80',
        available_after: '130',
        reference_number: 'DR-2026-001',
        project: null,
        remarks: 'Supplier delivery received.',
        performed_at: '2026-12-09T08:30:00+08:00',
        performer: {
            id: 1,
            name: 'Paul Ramos',
        },
    },
    {
        id: 2,
        movement_code: 'SM-2026-002',
        movement_type: 'reservation',
        movement_label: 'Reservation',
        material_code: 'MAT-002',
        material_description: 'Solar DC Cable',
        unit: 'M',
        quantity: '100',
        on_hand_before: '500',
        on_hand_after: '500',
        reserved_before: '0',
        reserved_after: '100',
        available_before: '500',
        available_after: '400',
        reference_number: 'MR-2026-001',
        project: 'KFC Bay Laguna',
        remarks: 'Materials reserved for approved requisition.',
        performed_at: '2026-12-09T09:00:00+08:00',
        performer: {
            id: 1,
            name: 'Paul Ramos',
        },
    },
    {
        id: 3,
        movement_code: 'SM-2026-003',
        movement_type: 'release',
        movement_label: 'Release',
        material_code: 'MAT-002',
        material_description: 'Solar DC Cable',
        unit: 'M',
        quantity: '100',
        on_hand_before: '500',
        on_hand_after: '400',
        reserved_before: '100',
        reserved_after: '0',
        available_before: '400',
        available_after: '400',
        reference_number: 'MA-2026-001',
        project: 'KFC Bay Laguna',
        remarks: 'Allocated materials released for deployment.',
        performed_at: '2026-12-09T09:30:00+08:00',
        performer: {
            id: 1,
            name: 'Paul Ramos',
        },
    },
    {
        id: 4,
        movement_code: 'SM-2026-004',
        movement_type: 'adjustment',
        movement_label: 'Adjustment',
        material_code: 'MAT-003',
        material_description: 'MC4 Connector',
        unit: 'PCS',
        quantity: '5',
        on_hand_before: '80',
        on_hand_after: '75',
        reserved_before: '10',
        reserved_after: '10',
        available_before: '70',
        available_after: '65',
        reference_number: 'ADJ-2026-001',
        project: null,
        remarks: 'Physical inventory count correction.',
        performed_at: '2026-12-09T10:00:00+08:00',
        performer: {
            id: 1,
            name: 'Paul Ramos',
        },
    },
    {
        id: 5,
        movement_code: 'SM-2026-005',
        movement_type: 'stock_out',
        movement_label: 'Stock Out',
        material_code: 'MAT-004',
        material_description: 'Mounting Rail',
        unit: 'PCS',
        quantity: '20',
        on_hand_before: '100',
        on_hand_after: '80',
        reserved_before: '0',
        reserved_after: '0',
        available_before: '100',
        available_after: '80',
        reference_number: 'SO-2026-001',
        project: 'KFC Marisol',
        remarks: 'Direct material issuance.',
        performed_at: '2026-12-09T10:15:00+08:00',
        performer: {
            id: 1,
            name: 'Paul Ramos',
        },
    },
    {
        id: 6,
        movement_code: 'SM-2026-006',
        movement_type: 'return',
        movement_label: 'Return',
        material_code: 'MAT-001',
        material_description: 'Solar Panel 550W',
        unit: 'PCS',
        quantity: '5',
        on_hand_before: '150',
        on_hand_after: '155',
        reserved_before: '20',
        reserved_after: '20',
        available_before: '130',
        available_after: '135',
        reference_number: 'RT-2026-001',
        project: 'KFC Gil Fernando',
        remarks: 'Unused materials returned to warehouse.',
        performed_at: '2026-12-09T10:30:00+08:00',
        performer: {
            id: 1,
            name: 'Paul Ramos',
        },
    },
];

// ==========================================
// CONFIGURATION
// ==========================================

const movementLabels: Record<MovementType, string> = {
    stock_in: 'Stock In',
    stock_out: 'Stock Out',
    adjustment: 'Adjustment',
    reservation: 'Reservation',
    release: 'Release',
    return: 'Return',
    cancellation: 'Cancellation',
};

const movementStyles: Record<MovementType, string> = {
    stock_in:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    stock_out:
        'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400',

    adjustment:
        'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

    reservation:
        'border-indigo-500/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',

    release:
        'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',

    return:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    cancellation:
        'border-border bg-muted text-muted-foreground',
};

// ==========================================
// FORMATTERS
// ==========================================

function formatNumber(value: number) {
    return new Intl.NumberFormat('en-PH').format(value);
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

    return date.toLocaleString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
    });
}

function getDateKey(value: string) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date(value));
}

// ==========================================
// STOCK MOVEMENTS PAGE
// ==========================================

export default function WarehousemanStockMovements() {
    const [search, setSearch] = useState('');
    const [movementType, setMovementType] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [perPage, setPerPage] = useState(25);
    const [page, setPage] = useState(1);

    const [selected, setSelected] =
        useState<Movement | null>(null);

    // ======================================
    // STATISTICS
    // ======================================

    const statistics = {
        total: movements.length,

        incoming: movements.filter(
            movement =>
                movement.movement_type === 'stock_in' ||
                movement.movement_type === 'return'
        ).length,

        outgoing: movements.filter(
            movement =>
                movement.movement_type === 'stock_out' ||
                movement.movement_type === 'release'
        ).length,

        adjustments: movements.filter(
            movement =>
                movement.movement_type === 'adjustment'
        ).length,
    };

    // ======================================
    // FILTERING
    // ======================================

    const filteredMovements = useMemo(() => {
        const query = search.trim().toLowerCase();

        return movements
            .filter(movement => {
                const searchable = [
                    movement.movement_code,
                    movement.material_code,
                    movement.material_description,
                    movement.reference_number ?? '',
                    movement.project ?? '',
                    movement.remarks ?? '',
                    movement.performer?.name ?? '',
                ];

                const matchesSearch = searchable.some(
                    value => value.toLowerCase().includes(query)
                );

                const matchesType =
                    movementType === 'all' ||
                    movement.movement_type === movementType;

                const date = getDateKey(
                    movement.performed_at
                );

                const matchesFrom =
                    !dateFrom || date >= dateFrom;

                const matchesTo =
                    !dateTo || date <= dateTo;

                return (
                    matchesSearch &&
                    matchesType &&
                    matchesFrom &&
                    matchesTo
                );
            })
            .sort(
                (a, b) =>
                    new Date(b.performed_at).getTime() -
                    new Date(a.performed_at).getTime()
            );
    }, [search, movementType, dateFrom, dateTo]);

    const lastPage = Math.max(
        1,
        Math.ceil(filteredMovements.length / perPage)
    );

    const currentPage = Math.min(page, lastPage);

    const paginatedMovements = filteredMovements.slice(
        (currentPage - 1) * perPage,
        currentPage * perPage
    );

    const hasFilters =
        Boolean(search) ||
        movementType !== 'all' ||
        Boolean(dateFrom) ||
        Boolean(dateTo);

    function clearFilters() {
        setSearch('');
        setMovementType('all');
        setDateFrom('');
        setDateTo('');
        setPage(1);
    }

    // ======================================
    // PAGE CONTENT
    // ======================================

    return (
        <>
            <Head title="Stock Movements" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Warehouse Inventory
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Stock Movements
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Monitor warehouse inventory transactions
                            and material movement history.
                        </p>
                    </div>

                    <span className="rounded-md border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                        Transaction History
                    </span>

                </header>

                {/* PREVIEW NOTICE */}

                <div className="rounded-md border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-700 dark:text-amber-400">
                    Frontend preview — displayed transactions
                    are sample records.
                </div>

                {/* STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                    {[
                        {
                            label: 'Total Movements',
                            value: statistics.total,
                            icon: ArrowLeftRight,
                            color: 'text-foreground',
                        },
                        {
                            label: 'Incoming',
                            value: statistics.incoming,
                            icon: ArrowDownLeft,
                            color: 'text-emerald-600 dark:text-emerald-400',
                        },
                        {
                            label: 'Outgoing',
                            value: statistics.outgoing,
                            icon: ArrowUpRight,
                            color: 'text-red-600 dark:text-red-400',
                        },
                        {
                            label: 'Adjustments',
                            value: statistics.adjustments,
                            icon: SlidersHorizontal,
                            color: 'text-amber-600 dark:text-amber-400',
                        },
                    ].map(stat => (
                        <div
                            key={stat.label}
                            className="min-w-0 rounded-lg border bg-card p-4"
                        >
                            <div className="flex items-center justify-between gap-2">

                                <p className="text-xs text-muted-foreground">
                                    {stat.label}
                                </p>

                                <stat.icon
                                    size={17}
                                    className={`shrink-0 ${stat.color}`}
                                />

                            </div>

                            <p className={`mt-2 text-2xl font-semibold tabular-nums ${stat.color}`}>
                                {formatNumber(stat.value)}
                            </p>
                        </div>
                    ))}

                </section>

                {/* MOVEMENT DIRECTORY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">

                                <History
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Movement History

                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Centralized records of warehouse
                                stock transactions.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {formatNumber(filteredMovements.length)} records
                        </span>

                    </div>

                    {/* SEARCH AND FILTERS */}

                    <div className="flex flex-wrap items-end gap-3 border-b p-4">

                        <div className="min-w-[200px] flex-1 space-y-1.5">

                            <label
                                htmlFor="movement-search"
                                className="text-xs font-medium"
                            >
                                Search
                            </label>

                            <div className="relative">

                                <Search
                                    size={16}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                />

                                <Input
                                    id="movement-search"
                                    placeholder="Search material, reference, project..."
                                    className="pl-9"
                                    value={search}
                                    onChange={event => {
                                        setSearch(event.target.value);
                                        setPage(1);
                                    }}
                                />

                            </div>

                        </div>

                        <div className="space-y-1.5">

                            <label
                                htmlFor="movement-type"
                                className="block text-xs font-medium"
                            >
                                Movement Type
                            </label>

                            <select
                                id="movement-type"
                                value={movementType}
                                onChange={event => {
                                    setMovementType(event.target.value);
                                    setPage(1);
                                }}
                                className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                            >
                                <option value="all">
                                    All Movements
                                </option>

                                {Object.entries(movementLabels).map(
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

                        </div>

                        <div className="space-y-1.5">

                            <label
                                htmlFor="date-from"
                                className="block text-xs font-medium"
                            >
                                Date From
                            </label>

                            <Input
                                id="date-from"
                                type="date"
                                value={dateFrom}
                                max={dateTo || undefined}
                                className="w-[145px] text-xs"
                                onChange={event => {
                                    setDateFrom(event.target.value);
                                    setPage(1);
                                }}
                            />

                        </div>

                        <div className="space-y-1.5">

                            <label
                                htmlFor="date-to"
                                className="block text-xs font-medium"
                            >
                                Date To
                            </label>

                            <Input
                                id="date-to"
                                type="date"
                                value={dateTo}
                                min={dateFrom || undefined}
                                className="w-[145px] text-xs"
                                onChange={event => {
                                    setDateTo(event.target.value);
                                    setPage(1);
                                }}
                            />

                        </div>

                        <div className="space-y-1.5">

                            <label
                                htmlFor="per-page"
                                className="block text-xs font-medium"
                            >
                                Show
                            </label>

                            <select
                                id="per-page"
                                value={perPage}
                                onChange={event => {
                                    setPerPage(Number(event.target.value));
                                    setPage(1);
                                }}
                                className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                            >
                                <option value={25}>25 per page</option>
                                <option value={50}>50 per page</option>
                                <option value={100}>100 per page</option>
                            </select>

                        </div>

                        {hasFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearFilters}
                            >
                                <X size={14} />
                                Clear
                            </Button>
                        )}

                    </div>

                    {/* MOVEMENT TABLE */}

                    <div className="w-full min-w-0 overflow-x-auto">

                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">

                                <tr>
                                    {[
                                        'Transaction',
                                        'Material',
                                        'Movement Type',
                                        'Quantity',
                                        'On Hand',
                                        'Reserved',
                                        'Available',
                                        'Performed By',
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

                                {paginatedMovements.map(movement => (
                                    <tr
                                        key={movement.id}
                                        className="hover:bg-muted/30"
                                    >

                                        {/* TRANSACTION */}

                                        <td className="min-w-[150px] whitespace-nowrap px-4 py-3">

                                            <button
                                                type="button"
                                                className="font-mono text-xs font-medium hover:underline"
                                                onClick={() =>
                                                    setSelected(movement)
                                                }
                                            >
                                                {movement.movement_code}
                                            </button>

                                            <p className="mt-1 text-[11px] text-muted-foreground">
                                                {formatDate(movement.performed_at)}
                                            </p>

                                        </td>

                                        {/* MATERIAL */}

                                        <td className="min-w-[170px] px-4 py-3">

                                            <p className="text-xs font-medium">
                                                {movement.material_description}
                                            </p>

                                            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                                                {movement.material_code}
                                            </p>

                                        </td>

                                        {/* MOVEMENT TYPE */}

                                        <td className="whitespace-nowrap px-4 py-3">

                                            <MovementStatus
                                                type={movement.movement_type}
                                            />

                                        </td>

                                        {/* QUANTITY */}

                                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums">

                                            <span className="font-semibold">
                                                {formatQuantity(movement.quantity)}
                                            </span>

                                            <span className="ml-1 text-muted-foreground">
                                                {movement.unit}
                                            </span>

                                        </td>

                                        {/* STOCK BALANCES */}

                                        <td className="whitespace-nowrap px-4 py-3">

                                            <BalanceChange
                                                before={movement.on_hand_before}
                                                after={movement.on_hand_after}
                                            />

                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3">

                                            <BalanceChange
                                                before={movement.reserved_before}
                                                after={movement.reserved_after}
                                            />

                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3">

                                            <BalanceChange
                                                before={movement.available_before}
                                                after={movement.available_after}
                                            />

                                        </td>

                                        {/* PERFORMER */}

                                        <td className="whitespace-nowrap px-4 py-3 text-xs">
                                            {movement.performer?.name ?? '—'}
                                        </td>

                                        {/* ACTIONS */}

                                        <td className="px-4 py-3">

                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="size-8"
                                                title="View transaction"
                                                aria-label="View transaction"
                                                onClick={() =>
                                                    setSelected(movement)
                                                }
                                            >
                                                <Eye size={16} />
                                            </Button>

                                        </td>

                                    </tr>
                                ))}

                                {/* EMPTY STATE */}

                                {!paginatedMovements.length && (
                                    <tr>
                                        <td
                                            colSpan={9}
                                            className="px-4 py-16 text-center"
                                        >

                                            <Package
                                                size={36}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                No matching stock movements
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Try adjusting your search
                                                or filters.
                                            </p>

                                            {hasFilters && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="mt-4"
                                                    onClick={clearFilters}
                                                >
                                                    Clear Filters
                                                </Button>
                                            )}

                                        </td>
                                    </tr>
                                )}

                            </tbody>

                        </table>

                    </div>

                    {/* PAGINATION */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">

                        <p className="text-xs text-muted-foreground">

                            Showing{' '}

                            {filteredMovements.length
                                ? (currentPage - 1) * perPage + 1
                                : 0}

                            –

                            {Math.min(
                                currentPage * perPage,
                                filteredMovements.length
                            )}

                            {' of '}

                            {formatNumber(filteredMovements.length)}

                            {' records'}

                        </p>

                        <div className="flex items-center gap-2">

                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Previous page"
                                disabled={currentPage <= 1}
                                onClick={() =>
                                    setPage(currentPage - 1)
                                }
                            >
                                <ChevronLeft size={16} />
                            </Button>

                            <span className="text-xs text-muted-foreground">
                                Page {currentPage} of {lastPage}
                            </span>

                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Next page"
                                disabled={currentPage >= lastPage}
                                onClick={() =>
                                    setPage(currentPage + 1)
                                }
                            >
                                <ChevronRight size={16} />
                            </Button>

                        </div>

                    </div>

                </section>

                {/* TRANSACTION DETAILS MODAL */}

                {selected && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                        onClick={() => setSelected(null)}
                    >

                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="movement-modal-title"
                            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border bg-background shadow-xl"
                            onClick={event => event.stopPropagation()}
                        >

                            {/* MODAL HEADER */}

                            <header className="flex items-start justify-between gap-3 border-b p-5">

                                <div>

                                    <h2
                                        id="movement-modal-title"
                                        className="text-lg font-semibold"
                                    >
                                        Transaction Details
                                    </h2>

                                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                                        {selected.movement_code}
                                    </p>

                                </div>

                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Close dialog"
                                    onClick={() => setSelected(null)}
                                >
                                    <X size={18} />
                                </Button>

                            </header>

                            {/* MODAL CONTENT */}

                            <div className="space-y-5 p-5">

                                {/* MATERIAL INFORMATION */}

                                <div className="flex flex-wrap items-start justify-between gap-3">

                                    <div>

                                        <p className="font-mono text-xs text-muted-foreground">
                                            {selected.material_code}
                                        </p>

                                        <p className="mt-1 text-base font-semibold">
                                            {selected.material_description}
                                        </p>

                                        <p className="mt-1 text-xs text-muted-foreground">
                                            Unit: {selected.unit}
                                        </p>

                                    </div>

                                    <MovementStatus
                                        type={selected.movement_type}
                                    />

                                </div>

                                {/* BALANCE CHANGES */}

                                <div className="space-y-2">

                                    <h3 className="text-sm font-semibold">
                                        Inventory Balance Changes
                                    </h3>

                                    <div className="grid gap-2 sm:grid-cols-3">

                                        <BalanceCard
                                            label="On Hand"
                                            before={selected.on_hand_before}
                                            after={selected.on_hand_after}
                                            unit={selected.unit}
                                        />

                                        <BalanceCard
                                            label="Reserved"
                                            before={selected.reserved_before}
                                            after={selected.reserved_after}
                                            unit={selected.unit}
                                        />

                                        <BalanceCard
                                            label="Available"
                                            before={selected.available_before}
                                            after={selected.available_after}
                                            unit={selected.unit}
                                        />

                                    </div>

                                </div>

                                {/* TRANSACTION INFORMATION */}

                                <div className="grid gap-3 sm:grid-cols-2">

                                    <Info
                                        label="Transaction Quantity"
                                        value={`${formatQuantity(selected.quantity)} ${selected.unit}`}
                                    />

                                    <Info
                                        label="Performed At"
                                        value={formatDate(selected.performed_at)}
                                    />

                                    <Info
                                        label="Performed By"
                                        value={selected.performer?.name}
                                    />

                                    <Info
                                        label="Reference Number"
                                        value={selected.reference_number}
                                    />

                                    <div className="sm:col-span-2">

                                        <Info
                                            label="Associated Project"
                                            value={selected.project}
                                        />

                                    </div>

                                    <div className="sm:col-span-2">

                                        <Info
                                            label="Remarks"
                                            value={selected.remarks}
                                        />

                                    </div>

                                </div>

                                <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                                    Stock movement records are read-only.
                                    Inventory changes must be performed
                                    through the Inventory or Material
                                    Allocations module.
                                </div>

                            </div>

                            {/* MODAL FOOTER */}

                            <footer className="flex justify-end border-t p-4">

                                <Button
                                    variant="outline"
                                    onClick={() => setSelected(null)}
                                >
                                    Close
                                </Button>

                            </footer>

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

function MovementStatus({
    type,
}: {
    type: MovementType;
}) {
    return (
        <span
            className={`inline-flex rounded-md border px-2 py-1 text-[11px] font-medium ${
                movementStyles[type] ??
                'border-border bg-muted text-muted-foreground'
            }`}
        >
            {movementLabels[type] ?? type}
        </span>
    );
}

function BalanceChange({
    before,
    after,
}: {
    before: string;
    after: string;
}) {
    const difference = Number(after) - Number(before);

    return (
        <div className="flex items-center gap-1.5 text-xs tabular-nums">

            <span className="text-muted-foreground">
                {formatQuantity(before)}
            </span>

            <span className="text-muted-foreground">
                →
            </span>

            <span
                className={`font-semibold ${
                    difference > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : difference < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-foreground'
                }`}
            >
                {formatQuantity(after)}
            </span>

        </div>
    );
}

function BalanceCard({
    label,
    before,
    after,
    unit,
}: {
    label: string;
    before: string;
    after: string;
    unit: string;
}) {
    return (
        <div className="rounded-md border bg-muted/30 p-3">

            <p className="text-[11px] text-muted-foreground">
                {label}
            </p>

            <div className="mt-2">

                <BalanceChange
                    before={before}
                    after={after}
                />

            </div>

            <p className="mt-1 text-[11px] text-muted-foreground">
                {unit}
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

            <p className="mt-1 break-words text-sm font-medium">
                {value || '—'}
            </p>

        </div>
    );
}

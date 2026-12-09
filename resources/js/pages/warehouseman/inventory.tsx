import { Head, router, usePage } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';

import {
    Package,
    Plus,
    Search,
    X,
    Eye,
    Pencil,
    History,
    PackagePlus,
    PackageMinus,
    SlidersHorizontal,
    ChevronLeft,
    ChevronRight,
    AlertCircle,
    CheckCircle2,
    Loader2,
    RefreshCw,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type Material = {
    id: number;
    material_code: string;
    description: string | null;
    material_type: string | null;
    material_group: string | null;
    material_group_description: string | null;
    unit: string | null;
    is_active: boolean;
    requires_review: boolean;
    review_reason: string | null;
    source: string;
    imported_at: string | null;
    created_at: string;
    updated_at: string;
};

type Inventory = {
    id: number;
    material_id: number;
    material: Material;
    on_hand_quantity: string;
    reserved_quantity: string;
    available_quantity: string;
    reorder_level: string | null;
    storage_location: string | null;
    remarks: string | null;
    stock_status: string;
    last_stock_in_at: string | null;
    last_stock_out_at: string | null;
    last_counted_at: string | null;
    updated_at: string;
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
    available_before: string;
    available_after: string;
    reference_number: string | null;
    remarks: string | null;
    performed_at: string;
    performer: {
        id: number;
        name: string;
    } | null;
};

type Pagination = {
    data: Inventory[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Statistics = {
    total: number;
    in_stock: number;
    low_stock: number;
    out_of_stock: number;
    fully_reserved: number;
    not_recorded: number;
};

type Filters = {
    search: string;
    status: string;
    per_page: number;
};

type PageProps = {
    inventories: Pagination;
    statistics: Statistics;
    filters: Filters;
};

type ModalMode =
    | 'add'
    | 'view'
    | 'edit'
    | 'stock-in'
    | 'stock-out'
    | 'adjust'
    | 'history'
    | null;

type InventoryForm = {
    material_id: number | null;
    storage_location: string;
    reorder_level: string;
    remarks: string;
    quantity: string;
    actual_quantity: string;
    reference_number: string;
};

const emptyForm: InventoryForm = {
    material_id: null,
    storage_location: '',
    reorder_level: '',
    remarks: '',
    quantity: '',
    actual_quantity: '',
    reference_number: '',
};

// ==========================================
// CONFIGURATION
// ==========================================

const baseUrl = '/warehouseman/inventory';

const statusLabels: Record<string, string> = {
    in_stock: 'In Stock',
    low_stock: 'Low Stock',
    out_of_stock: 'Out of Stock',
    fully_reserved: 'Fully Reserved',
};

const statusStyles: Record<string, string> = {
    in_stock:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    low_stock:
        'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

    out_of_stock:
        'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400',

    fully_reserved:
        'border-indigo-500/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
};

const modalTitles: Record<string, string> = {
    add: 'Register Stock',
    view: 'Inventory Details',
    edit: 'Edit Inventory Information',
    'stock-in': 'Stock In',
    'stock-out': 'Stock Out',
    adjust: 'Adjust Physical Stock',
    history: 'Transaction History',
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

function validQuantity(
    value: string,
    allowZero = false
) {
    if (!/^\d{1,11}(\.\d{1,4})?$/.test(value.trim())) {
        return false;
    }

    return allowZero
        ? Number(value) >= 0
        : Number(value) > 0;
}

// ==========================================
// INVENTORY PAGE
// ==========================================

export default function WarehousemanInventory() {
    const {
        inventories,
        statistics,
        filters,
    } = usePage<PageProps>().props;

    const [search, setSearch] = useState(filters.search);
    const [loading, setLoading] = useState(false);

    const [modal, setModal] = useState<ModalMode>(null);

    const [selected, setSelected] =
        useState<Inventory | null>(null);

    const [selectedMaterial, setSelectedMaterial] =
        useState<Material | null>(null);

    const [materialSearch, setMaterialSearch] =
        useState('');

    const [materialResults, setMaterialResults] =
        useState<Material[]>([]);

    const [searchingMaterials, setSearchingMaterials] =
        useState(false);

    const [movements, setMovements] =
        useState<Movement[]>([]);

    const [loadingDetails, setLoadingDetails] =
        useState(false);

    const [processing, setProcessing] =
        useState(false);

    const [errors, setErrors] =
        useState<Record<string, string>>({});

    const [notice, setNotice] = useState('');

    const [form, setForm] =
        useState<InventoryForm>({ ...emptyForm });

    // ======================================
    // FILTER SYNCHRONIZATION
    // ======================================

    useEffect(() => {
        setSearch(filters.search);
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

    // ======================================
    // MATERIAL MASTER SEARCH
    // ======================================

    useEffect(() => {
        if (
            modal !== 'add' ||
            materialSearch.trim().length < 2 ||
            selectedMaterial
        ) {
            setMaterialResults([]);
            setSearchingMaterials(false);
            return;
        }

        const controller = new AbortController();

        const timeout = window.setTimeout(async () => {
            setSearchingMaterials(true);

            try {
                const response = await fetch(
                    `${baseUrl}/materials/search?search=${
                        encodeURIComponent(materialSearch.trim())
                    }`,
                    {
                        headers: {
                            Accept: 'application/json',
                        },
                        signal: controller.signal,
                    }
                );

                if (!response.ok) {
                    throw new Error('Material search failed.');
                }

                const data = await response.json();

                if (!controller.signal.aborted) {
                    setMaterialResults(data.materials ?? []);
                    setErrors(previous => {
                        const next = { ...previous };
                        delete next.search;
                        return next;
                    });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setErrors(previous => ({
                        ...previous,
                        search: 'Unable to retrieve materials.',
                    }));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setSearchingMaterials(false);
                }
            }
        }, 350);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [materialSearch, modal, selectedMaterial]);

    // ======================================
    // LOAD INVENTORY DETAILS
    // ======================================

    const detailId = selected?.id;

    useEffect(() => {
        if (
            !detailId ||
            (modal !== 'view' && modal !== 'history')
        ) {
            setLoadingDetails(false);
            return;
        }

        const controller = new AbortController();

        async function loadDetails() {
            setLoadingDetails(true);

            try {
                const response = await fetch(
                    `${baseUrl}/${detailId}`,
                    {
                        headers: {
                            Accept: 'application/json',
                        },
                        signal: controller.signal,
                    }
                );

                if (!response.ok) {
                    throw new Error('Unable to load inventory.');
                }

                const data = await response.json();

                if (!controller.signal.aborted) {
                    setSelected(data.inventory);
                    setMovements(data.movements ?? []);
                }
            } catch {
                if (!controller.signal.aborted) {
                    setErrors(previous => ({
                        ...previous,
                        details: 'Unable to retrieve inventory details.',
                    }));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingDetails(false);
                }
            }
        }

        loadDetails();

        return () => controller.abort();
    }, [detailId, modal]);

    // ======================================
    // MODAL MANAGEMENT
    // ======================================

    function openAdd(material: Material | null = null) {
        setSelected(null);
        setSelectedMaterial(material);
        setMaterialSearch('');
        setMaterialResults([]);
        setErrors({});
        setForm({ ...emptyForm, material_id: material?.id ?? null });
        setModal('add');
    }

    function openModal(
        mode: ModalMode,
        inventory: Inventory
    ) {
        setSelected(inventory);
        setErrors({});
        setMovements([]);

        setForm({
            ...emptyForm,
            material_id: inventory.material_id,
            storage_location:
                inventory.storage_location ?? '',
            reorder_level:
                inventory.reorder_level ?? '',
            remarks:
                mode === 'edit'
                    ? inventory.remarks ?? ''
                    : '',
            actual_quantity:
                formatQuantity(inventory.on_hand_quantity),
        });

        setModal(mode);
    }

    function closeModal() {
        if (processing) return;

        setModal(null);
        setSelected(null);
        setSelectedMaterial(null);
        setMaterialResults([]);
        setMovements([]);
        setErrors({});
        setForm({ ...emptyForm });
    }

    useEffect(() => {
        function handleEscape(event: KeyboardEvent) {
            if (
                event.key === 'Escape' &&
                modal &&
                !processing
            ) {
                closeModal();
            }
        }

        document.addEventListener('keydown', handleEscape);

        return () => {
            document.removeEventListener(
                'keydown',
                handleEscape
            );
        };
    }, [modal, processing]);

    function updateField<K extends keyof InventoryForm>(
        key: K,
        value: InventoryForm[K]
    ) {
        setForm(previous => ({
            ...previous,
            [key]: value,
        }));

        setErrors(previous => {
            const next = { ...previous };
            delete next[key];
            return next;
        });
    }

    function selectMaterial(material: Material) {
        setSelectedMaterial(material);
        updateField('material_id', material.id);
        setMaterialResults([]);
    }

    // ======================================
    // FORM VALIDATION
    // ======================================

    function validateForm() {
        const nextErrors: Record<string, string> = {};

        if (modal === 'add' && !form.material_id) {
            nextErrors.material_id =
                'Select a material from the Material Master.';
        }

        if (
            (modal === 'add' || modal === 'edit') &&
            form.reorder_level !== '' &&
            !validQuantity(form.reorder_level, true)
        ) {
            nextErrors.reorder_level =
                'Enter a valid reorder level.';
        }

        if (
            modal === 'stock-in' ||
            modal === 'stock-out'
        ) {
            if (!validQuantity(form.quantity)) {
                nextErrors.quantity =
                    'Enter a positive quantity with up to four decimal places.';
            }

            if (
                modal === 'stock-out' &&
                selected &&
                Number(form.quantity) >
                    Number(selected.available_quantity)
            ) {
                nextErrors.quantity =
                    'Quantity exceeds available stock.';
            }
        }

        if (modal === 'adjust') {
            if (!validQuantity(form.actual_quantity, true)) {
                nextErrors.actual_quantity =
                    'Enter a valid physical stock quantity.';
            }

            if (
                selected &&
                Number(form.actual_quantity) <
                    Number(selected.reserved_quantity)
            ) {
                nextErrors.actual_quantity =
                    'Physical stock cannot be lower than reserved stock.';
            }

            if (!form.remarks.trim()) {
                nextErrors.remarks =
                    'An adjustment reason is required.';
            }
        }

        setErrors(nextErrors);

        return Object.keys(nextErrors).length === 0;
    }

    // ======================================
    // SUBMIT INVENTORY TRANSACTIONS
    // ======================================

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (processing || !validateForm()) return;

        if (modal !== 'add' && !selected) return;

        setProcessing(true);

        const options = {
            preserveScroll: true,

            onSuccess: () => {
                setModal(null);
                setSelected(null);
                setSelectedMaterial(null);
                setErrors({});
                setForm({ ...emptyForm });
                setNotice('Inventory transaction saved successfully.');
            },

            onError: (serverErrors: Record<string, string>) => {
                setErrors(serverErrors);
            },

            onFinish: () => setProcessing(false),
        };

        if (modal === 'add') {
            router.post(
                baseUrl,
                {
                    material_id: form.material_id,
                    storage_location: form.storage_location,
                    reorder_level: form.reorder_level || null,
                    remarks: form.remarks,
                },
                options
            );

            return;
        }

        const url = `${baseUrl}/${selected!.id}`;

        if (modal === 'edit') {
            router.put(
                url,
                {
                    storage_location: form.storage_location,
                    reorder_level: form.reorder_level || null,
                    remarks: form.remarks,
                },
                options
            );

            return;
        }

        if (
            modal === 'stock-in' ||
            modal === 'stock-out'
        ) {
            router.post(
                `${url}/${modal}`,
                {
                    quantity: form.quantity,
                    reference_number: form.reference_number,
                    remarks: form.remarks,
                },
                options
            );

            return;
        }

        if (modal === 'adjust') {
            router.post(
                `${url}/adjust`,
                {
                    actual_quantity: form.actual_quantity,
                    reference_number: form.reference_number,
                    remarks: form.remarks,
                },
                options
            );

            return;
        }

        setProcessing(false);
    }

    const isFormModal =
        modal !== null &&
        !['view', 'history'].includes(modal);

    const hasFilters =
        Boolean(filters.search) ||
        filters.status !== 'all';

    return (
        <>
            <Head title="Inventory" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Warehouse Inventory
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Inventory
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Monitor warehouse stock balances and availability.
                        </p>
                    </div>

                    <div className="flex gap-2">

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

                        <Button onClick={() => openAdd()}>
                            <Plus size={16}/>
                            Register Stock
                        </Button>

                    </div>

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

                {/* INVENTORY STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                    {[
                        {
                            label: 'In Stock',
                            value: statistics.in_stock,
                            color: 'text-emerald-600 dark:text-emerald-400',
                            status: 'in_stock',
                        },
                        {
                            label: 'Low Stock',
                            value: statistics.low_stock,
                            color: 'text-amber-600 dark:text-amber-400',
                            status: 'low_stock',
                        },
                        {
                            label: 'Out of Stock',
                            value: statistics.out_of_stock,
                            color: 'text-red-600 dark:text-red-400',
                            status: 'out_of_stock',
                        },
                        {
                            label: 'Fully Reserved',
                            value: statistics.fully_reserved,
                            color: 'text-indigo-600 dark:text-indigo-400',
                            status: 'fully_reserved',
                        },
                    ].map(stat => (
                        <button
                            key={stat.status}
                            type="button"
                            disabled={loading}
                            onClick={() =>
                                applyFilters({
                                    status:
                                        filters.status === stat.status
                                            ? 'all'
                                            : stat.status,
                                })
                            }
                            className={`rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/30 ${
                                filters.status === stat.status
                                    ? 'ring-1 ring-red-700'
                                    : ''
                            }`}
                        >
                            <p className="text-xs text-muted-foreground">
                                {stat.label}
                            </p>

                            <p className={`mt-2 text-2xl font-semibold tabular-nums ${stat.color}`}>
                                {formatNumber(stat.value)}
                            </p>
                        </button>
                    ))}

                </section>

                {/* INVENTORY DIRECTORY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <Package size={17} className="text-muted-foreground"/>
                                Warehouse Stock
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Registered warehouse stock records.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {formatNumber(statistics.total)} records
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
                            <div className="relative flex-1">
                                <Search
                                    size={16}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                />

                                <Input
                                    aria-label="Search inventory"
                                    placeholder="Search material or location..."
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
                            aria-label="Stock status"
                            value={filters.status}
                            disabled={loading}
                            onChange={event =>
                                applyFilters({
                                    status: event.target.value,
                                })
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">All Statuses</option>

                            {Object.entries(statusLabels).map(
                                ([value, label]) => (
                                    <option key={value} value={value}>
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

                    {/* INVENTORY TABLE */}

                    <div className="overflow-x-auto">

                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                <tr>
                                    {['Material Code','Description','Location','Unit','On Hand','Reserved','Available','Status','Actions'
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

                                {inventories.data.map(inventory => {
                                    const material = inventory.material;
                                    const usable = material.is_active && !material.requires_review;
                                    return <tr key={inventory.id} className="hover:bg-muted/30">
                                        <td className="whitespace-nowrap px-4 py-3"><button type="button" className="font-mono text-xs font-medium hover:underline" onClick={() => openModal('view', inventory)}>{material.material_code}</button></td>
                                        <td className="min-w-[220px] px-4 py-3 text-xs">{material.description || 'No description'}</td>
                                        <td className="px-4 py-3 text-xs">{inventory.storage_location || '—'}</td>
                                        <td className="px-4 py-3 text-xs">{material.unit || '—'}</td>
                                        <td className="px-4 py-3 text-xs tabular-nums">{formatQuantity(inventory.on_hand_quantity)}</td>
                                        <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">{formatQuantity(inventory.reserved_quantity)}</td>
                                        <td className="px-4 py-3 text-xs font-semibold tabular-nums">{formatQuantity(inventory.available_quantity)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap"><StockStatus status={inventory.stock_status}/>{!usable && <p className="mt-1 text-xs text-amber-600">Material restricted</p>}</td>
                                        <td className="px-4 py-3"><div className="flex items-center gap-1">
                                            <Button variant="ghost" size="icon" className="size-8" title="View details" aria-label="View details" onClick={() => openModal('view',inventory)}><Eye size={16}/></Button>
                                            <Button variant="ghost" size="icon" className="size-8" title="Edit inventory" aria-label="Edit inventory" onClick={() => openModal('edit',inventory)}><Pencil size={16}/></Button>
                                            <Button variant="ghost" size="icon" className="size-8" title="Stock In" aria-label="Stock In" disabled={!usable} onClick={() => openModal('stock-in',inventory)}><PackagePlus size={16}/></Button>
                                            <Button variant="ghost" size="icon" className="size-8" title="Stock Out" aria-label="Stock Out" disabled={!usable || Number(inventory.available_quantity) <= 0} onClick={() => openModal('stock-out',inventory)}><PackageMinus size={16}/></Button>
                                            <Button variant="ghost" size="icon" className="size-8" title="Adjust stock" aria-label="Adjust stock" onClick={() => openModal('adjust',inventory)}><SlidersHorizontal size={16}/></Button>
                                            <Button variant="ghost" size="icon" className="size-8" title="Transaction history" aria-label="Transaction history" onClick={() => openModal('history',inventory)}><History size={16}/></Button>
                                        </div></td>
                                    </tr>;
                                })}

                                {!inventories.data.length && (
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
                                                {statistics.total
                                                    ? 'No matching inventory records'
                                                    : 'No inventory records yet'}
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {statistics.total
                                                    ? 'Try adjusting your search or filters.'
                                                    : 'Register an existing verified material from the Material Master.'}
                                            </p>

                                            {!statistics.total && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="mt-4"
                                                    onClick={() => openAdd()}
                                                >
                                                    <Plus size={15}/>
                                                    Register Stock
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
                            Showing {inventories.from ?? 0}–{inventories.to ?? 0}
                            {' of '}
                            {formatNumber(inventories.total)} records
                        </p>

                        <div className="flex items-center gap-2">

                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Previous page"
                                disabled={loading || inventories.current_page <= 1}
                                onClick={() =>
                                    applyFilters({}, inventories.current_page - 1)
                                }
                            >
                                <ChevronLeft size={16}/>
                            </Button>

                            <span className="text-xs text-muted-foreground">
                                Page {inventories.current_page}
                                {' of '}
                                {inventories.last_page}
                            </span>

                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Next page"
                                disabled={loading || inventories.current_page >= inventories.last_page}
                                onClick={() =>
                                    applyFilters({}, inventories.current_page + 1)
                                }
                            >
                                <ChevronRight size={16}/>
                            </Button>

                        </div>

                    </div>

                </section>

                {/* INVENTORY MODAL */}

                {modal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="inventory-modal-title"
                            className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border bg-background shadow-xl ${
                                modal === 'history'
                                    ? 'max-w-5xl'
                                    : 'max-w-xl'
                            }`}
                        >

                            <header className="flex items-start justify-between gap-3 border-b p-5">

                                <div>
                                    <h2
                                        id="inventory-modal-title"
                                        className="text-lg font-semibold"
                                    >
                                        {modalTitles[modal]}
                                    </h2>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {selected?.material.material_code ??
                                            'Select a registered GEMI material'}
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

                            <form onSubmit={submit}>

                                <div className="space-y-4 p-5">

                                    {/* SELECT MATERIAL */}

                                    {modal === 'add' && (
                                        <div className="space-y-2">

                                            <label
                                                htmlFor="material-search"
                                                className="text-xs font-medium"
                                            >
                                                Material *
                                            </label>

                                            {selectedMaterial ? (
                                                <div className="flex items-start justify-between gap-3 rounded-md border bg-muted/30 p-3">

                                                    <div>
                                                        <p className="font-mono text-xs text-muted-foreground">
                                                            {selectedMaterial.material_code}
                                                        </p>

                                                        <p className="mt-1 text-sm font-medium">
                                                            {selectedMaterial.description}
                                                        </p>

                                                        <p className="mt-1 text-xs text-muted-foreground">
                                                            Unit: {selectedMaterial.unit}
                                                        </p>
                                                    </div>

                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        disabled={processing}
                                                        aria-label="Remove selected material"
                                                        onClick={() => {
                                                            setSelectedMaterial(null);
                                                            updateField('material_id', null);
                                                            setMaterialSearch('');
                                                        }}
                                                    >
                                                        <X size={15}/>
                                                    </Button>

                                                </div>
                                            ) : (
                                                <>
                                                    <Input
                                                        id="material-search"
                                                        placeholder="Search material code or description..."
                                                        value={materialSearch}
                                                        disabled={processing}
                                                        maxLength={255}
                                                        onChange={event =>
                                                            setMaterialSearch(event.target.value)
                                                        }
                                                    />

                                                    {searchingMaterials && (
                                                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                                                            <Loader2 size={14} className="animate-spin"/>
                                                            Searching Material Master...
                                                        </p>
                                                    )}

                                                    {materialResults.length > 0 && (
                                                        <div className="max-h-56 divide-y overflow-auto rounded-md border">

                                                            {materialResults.map(material => (
                                                                <button
                                                                    key={material.id}
                                                                    type="button"
                                                                    className="w-full p-3 text-left hover:bg-muted/50"
                                                                    onClick={() =>
                                                                        selectMaterial(material)
                                                                    }
                                                                >
                                                                    <p className="font-mono text-xs text-muted-foreground">
                                                                        {material.material_code}
                                                                    </p>

                                                                    <p className="mt-1 text-xs font-medium">
                                                                        {material.description}
                                                                    </p>

                                                                    <p className="mt-1 text-[11px] text-muted-foreground">
                                                                        {material.unit}
                                                                    </p>
                                                                </button>
                                                            ))}

                                                        </div>
                                                    )}

                                                    {!searchingMaterials &&
                                                        materialSearch.trim().length >= 2 &&
                                                        !materialResults.length &&
                                                        !errors.search && (
                                                            <p className="text-xs text-muted-foreground">
                                                                No eligible unregistered materials found.
                                                            </p>
                                                        )}
                                                </>
                                            )}

                                        </div>
                                    )}

                                    {/* CURRENT MATERIAL */}

                                    {selected && (
                                        <div className="space-y-3">

                                            <p className="text-sm font-medium">
                                                {selected.material.description}
                                            </p>

                                            <div className="grid grid-cols-3 gap-2">

                                                <QuantityCard
                                                    label="On Hand"
                                                    value={selected.on_hand_quantity}
                                                    unit={selected.material.unit}
                                                />

                                                <QuantityCard
                                                    label="Reserved"
                                                    value={selected.reserved_quantity}
                                                    unit={selected.material.unit}
                                                />

                                                <QuantityCard
                                                    label="Available"
                                                    value={selected.available_quantity}
                                                    unit={selected.material.unit}
                                                />

                                            </div>

                                        </div>
                                    )}

                                    {/* ADD AND EDIT INFORMATION */}

                                    {(modal === 'add' || modal === 'edit') && (
                                        <>
                                            <Field label="Storage Location">
                                                <Input
                                                    value={form.storage_location}
                                                    maxLength={255}
                                                    disabled={processing}
                                                    placeholder="e.g. Rack A-01"
                                                    onChange={event =>
                                                        updateField('storage_location', event.target.value)
                                                    }
                                                />
                                            </Field>

                                            <Field label="Reorder Level">
                                                <Input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={form.reorder_level}
                                                    disabled={processing}
                                                    placeholder="Optional"
                                                    onChange={event =>
                                                        updateField('reorder_level', event.target.value)
                                                    }
                                                />
                                            </Field>

                                            {modal === 'add' && (
                                                <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                                                    New inventory records start
                                                    with zero stock. Use Stock In
                                                    to record actual received materials.
                                                </div>
                                            )}
                                        </>
                                    )}

                                    {/* STOCK IN / STOCK OUT */}

                                    {(modal === 'stock-in' || modal === 'stock-out') && (
                                        <Field label={`Quantity (${selected?.material.unit ?? ''}) *`}>
                                            <Input
                                                type="text"
                                                inputMode="decimal"
                                                value={form.quantity}
                                                disabled={processing}
                                                placeholder="Enter quantity"
                                                onChange={event =>
                                                    updateField('quantity', event.target.value)
                                                }
                                            />
                                        </Field>
                                    )}

                                    {/* PHYSICAL COUNT */}

                                    {modal === 'adjust' && (
                                        <>
                                            <Field label="Actual Physical Quantity *">
                                                <Input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={form.actual_quantity}
                                                    disabled={processing}
                                                    onChange={event =>
                                                        updateField('actual_quantity', event.target.value)
                                                    }
                                                />
                                            </Field>

                                            <div className="flex items-start gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3 text-xs">
                                                <AlertCircle
                                                    size={16}
                                                    className="shrink-0 text-amber-600"
                                                />

                                                <p>
                                                    Enter the actual counted stock,
                                                    not the adjustment difference.
                                                    Existing reservations will remain protected.
                                                </p>
                                            </div>
                                        </>
                                    )}

                                    {/* REFERENCE NUMBER */}

                                    {['stock-in', 'stock-out', 'adjust'].includes(modal) && (
                                        <Field label="Reference Number">
                                            <Input
                                                value={form.reference_number}
                                                maxLength={100}
                                                disabled={processing}
                                                placeholder="Delivery receipt or document reference"
                                                onChange={event =>
                                                    updateField('reference_number', event.target.value)
                                                }
                                            />
                                        </Field>
                                    )}

                                    {/* REMARKS */}

                                    {isFormModal && (
                                        <Field label={
                                            modal === 'adjust'
                                                ? 'Adjustment Reason *'
                                                : 'Remarks (Optional)'
                                        }>
                                            <textarea
                                                rows={3}
                                                maxLength={2000}
                                                disabled={processing}
                                                value={form.remarks}
                                                onChange={event =>
                                                    updateField('remarks', event.target.value)
                                                }
                                                className="w-full rounded-md border border-input bg-background p-3 text-sm"
                                            />
                                        </Field>
                                    )}

                                    {/* INVENTORY DETAILS */}

                                    {modal === 'view' && selected && (
                                        <div className="grid gap-3 sm:grid-cols-2">

                                            <Info
                                                label="Stock Status"
                                                value={statusLabels[selected.stock_status] ?? selected.stock_status}
                                            />

                                            <Info
                                                label="Storage Location"
                                                value={selected.storage_location}
                                            />

                                            <Info
                                                label="Reorder Level"
                                                value={formatQuantity(selected.reorder_level)}
                                            />

                                            <Info
                                                label="Last Stock In"
                                                value={formatDate(selected.last_stock_in_at)}
                                            />

                                            <Info
                                                label="Last Stock Out"
                                                value={formatDate(selected.last_stock_out_at)}
                                            />

                                            <Info
                                                label="Last Physical Count"
                                                value={formatDate(selected.last_counted_at)}
                                            />

                                            <div className="sm:col-span-2">
                                                <Info
                                                    label="Remarks"
                                                    value={selected.remarks}
                                                />
                                            </div>

                                        </div>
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

                                                                {movement.reference_number && (
                                                                    <p className="mt-1 text-muted-foreground">
                                                                        Ref: {movement.reference_number}
                                                                    </p>
                                                                )}
                                                            </td>

                                                            <td className="px-3 py-3">
                                                                {movement.movement_label}
                                                            </td>

                                                            <td className="px-3 py-3 tabular-nums">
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

                                                    {!movements.length && !loadingDetails && !errors.details && (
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

                                            <p className="border-t p-3 text-xs text-muted-foreground">
                                                Showing up to 20 recent transactions.
                                            </p>

                                        </div>
                                    )}

                                    {loadingDetails && (
                                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <Loader2 size={15} className="animate-spin"/>
                                            Loading inventory details...
                                        </p>
                                    )}

                                    {/* VALIDATION ERRORS */}

                                    {Object.keys(errors).length > 0 && (
                                        <div
                                            role="alert"
                                            className="space-y-1 rounded-md border border-red-500/20 bg-red-500/5 p-3"
                                        >
                                            {Object.entries(errors).map(
                                                ([key, message]) => (
                                                    <p
                                                        key={key}
                                                        className="text-xs text-red-600 dark:text-red-400"
                                                    >
                                                        {message}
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
                                        {isFormModal ? 'Cancel' : 'Close'}
                                    </Button>

                                    {modal === 'view' && selected && <><Button type="button" variant="outline" onClick={() => openModal('edit', selected)}>Edit Inventory</Button><Button type="button" variant="outline" onClick={() => openModal('adjust', selected)}>Adjust Stock</Button><Button type="button" variant="outline" onClick={() => openModal('history', selected)}>History</Button></>}
                                    {isFormModal && (
                                        <Button
                                            type="submit"
                                            disabled={processing}
                                        >
                                            {processing
                                                ? 'Saving...'
                                                : modal === 'add'
                                                    ? 'Register Stock'
                                                    : modal === 'edit'
                                                        ? 'Save Changes'
                                                        : modal === 'stock-in'
                                                            ? 'Confirm Stock In'
                                                            : modal === 'stock-out'
                                                                ? 'Confirm Stock Out'
                                                                : 'Confirm Adjustment'}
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
// STOCK STATUS
// ==========================================

function StockStatus({ status }: { status: string }) {
    return (
        <span className={`inline-flex rounded-md border px-2 py-1 text-[11px] font-medium ${
            statusStyles[status] ??
            'border-border bg-muted text-muted-foreground'
        }`}>
            {statusLabels[status] ?? status}
        </span>
    );
}

// ==========================================
// INVENTORY ACTIONS
// ==========================================

// ==========================================
// SHARED COMPONENTS
// ==========================================

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block space-y-2">
            <span className="text-xs font-medium">
                {label}
            </span>
            {children}
        </label>
    );
}

function QuantityCard({
    label,
    value,
    unit,
}: {
    label: string;
    value: string;
    unit: string | null;
}) {
    return (
        <div className="rounded-md border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 text-lg font-semibold tabular-nums">
                {formatQuantity(value)}
            </p>

            <p className="text-[11px] text-muted-foreground">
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

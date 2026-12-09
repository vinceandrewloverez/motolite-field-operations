import { Head, router, usePage } from '@inertiajs/react';
import { useEffect, useState, useRef, type FormEvent } from 'react';

import {
    Database, ShieldCheck, PackageCheck, ClipboardList, ArrowRight,
    ScanBarcode, Printer, Download,
    Search,
    X,
    ChevronLeft,
    ChevronRight,
    CheckCircle2,
    AlertCircle,
    Ban,
    Eye,
    RefreshCw,
    Plus,
    Pencil,
    RotateCcw,
    Trash2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Loader from '@/components/ui/loader';
import JsBarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import { BrowserMultiFormatReader } from '@zxing/browser';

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

type Pagination = {
    data: Material[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Filters = {
    search: string;
    status: string;
    material_type: string;
    material_group: string;
    per_page: number;
};

type Statistics = {
    total: number;
    active: number;
    inactive: number;
    verified: number;
    requires_review: number;
};

type PageProps = {
    materials: Pagination;
    statistics: Statistics;
    filters: Filters;
    options: {
        material_types: string[];
        units: string[];
        material_groups: {
            material_group: string;
            description: string | null;
        }[];
    };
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

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
    });
}

// ==========================================
// MATERIAL MASTER PAGE
// ==========================================

export default function WarehousemanMaterials() {
    const {
        materials,
        statistics,
        filters,
        options,
    } = usePage<PageProps>().props;

    const baseUrl = '/warehouseman/materials';

    const [search, setSearch] = useState(
        filters.search ?? ''
    );

    const [selected, setSelected] =
        useState<Material | null>(null);

    const [loading, setLoading] = useState(false);
    const [labelItems, setLabelItems] = useState<Material[]>([]);
    const [checked, setChecked] = useState<Record<number, Material>>({});
    const [scanning, setScanning] = useState(false);
    const eligible = (m: Material) => m.is_active && !m.requires_review;
    const chosen = Object.values(checked).filter(m => materials.data.some(x => x.id === m.id && eligible(x)));
    const [creating, setCreating] = useState(false);
    const [initialMode, setInitialMode] = useState<Mode>('view');

    function openMaterial(material: Material, mode: Mode = 'view') {
        setCreating(false);
        setInitialMode(mode);
        setSelected(material);
    }

    useEffect(() => {
        setSearch(filters.search ?? '');
    }, [filters.search]);

    const hasFilters =
        Boolean(filters.search)
        || filters.status !== 'all'
        || Boolean(filters.material_type)
        || Boolean(filters.material_group);

    // ======================================
    // SERVER-SIDE FILTERING
    // ======================================

    function applyFilters(
        changes: Partial<Filters> = {},
        page = 1
    ) {
        if (loading) return;

        const values = {
            ...filters,
            search: search.trim(),
            ...changes,
            page,
        };

        router.get(baseUrl, values, {
            preserveState: true,
            preserveScroll: true,
            replace: true,

            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    }

    function submitSearch(event: FormEvent<HTMLFormElement>) {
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
            material_type: '',
            material_group: '',
        });
    }

    // ======================================
    // PAGINATION
    // ======================================

    const currentPage = materials.current_page;
    const lastPage = materials.last_page;

    const pageNumbers = Array.from(
        new Set([
            1,
            currentPage - 1,
            currentPage,
            currentPage + 1,
            lastPage,
        ])
    )
        .filter(page => page >= 1 && page <= lastPage)
        .sort((a, b) => a - b);

    return (
        <>
            <Head title="Material Master" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Warehouse Inventory
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Material Master
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Manage GEMI and manually registered material records.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                    <Button variant="outline" disabled={loading} onClick={() => setScanning(true)}><ScanBarcode size={16}/> Scan Material</Button>
                    <Button variant="outline" disabled={loading || !chosen.length} onClick={() => setLabelItems(chosen)}><Printer size={16}/> Print Labels ({chosen.length})</Button>
                    <Button disabled={loading} onClick={() => setCreating(true)}><Plus size={16}/> Add Material</Button>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() => {
                            setSelected(null);

                            router.reload({
                                onStart: () => setLoading(true),
                                onFinish: () => setLoading(false),
                            });
                        }}
                    >
                        <RefreshCw
                            size={15}
                            className={loading ? 'animate-spin' : ''}
                        />

                        Refresh
                    </Button>

                    </div>
                </header>

                {/* MATERIAL DASHBOARD */}
                <section aria-label="Material status overview" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {[
                        { label: 'Verified Materials', value: statistics.verified, status: 'verified', icon: ShieldCheck, color: 'text-emerald-600 dark:text-emerald-400' },
                        { label: 'Active Materials', value: statistics.active, status: 'active', icon: PackageCheck, color: 'text-blue-600 dark:text-blue-400' },
                        { label: 'Inactive Materials', value: statistics.inactive, status: 'inactive', icon: Ban, color: 'text-red-600 dark:text-red-400' },
                        { label: 'Requires Review', value: statistics.requires_review, status: 'review', icon: ClipboardList, color: 'text-amber-600 dark:text-amber-400' },
                    ].map(({ label, value, status, icon: Icon, color }) => (
                        <button key={status} type="button" disabled={loading}
                            aria-pressed={filters.status === status}
                            onClick={() => { setSearch(''); applyFilters({ status: filters.status === status ? 'all' : status, search: '', material_type: '', material_group: '' }); }}
                            className={`min-w-0 rounded-lg border bg-card p-4 text-left transition hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${filters.status === status ? 'ring-2 ring-ring' : ''}`}>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                                <Icon size={19} className={`shrink-0 ${color}`} />
                            </div>
                            <p className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(value)}</p>
                            <div className={`mt-3 flex items-center justify-between gap-1 text-xs ${color}`}>
                                <span>{status === 'review' ? 'Review materials' : 'View materials'}</span><ArrowRight size={14} />
                            </div>
                        </button>
                    ))}
                </section>
                {filters.status === 'review' && <div className="flex items-start gap-3 rounded-lg border bg-card p-4"><AlertCircle size={19} className="shrink-0 text-amber-600 dark:text-amber-400"/><div className="flex-1"><p className="text-sm font-semibold">Materials requiring review</p><p className="mt-1 text-xs text-muted-foreground">Open Review beside a material, check its details against an authorized reference, correct any errors, then verify it.</p></div><Button variant="outline" size="sm" disabled={loading} onClick={clearFilters}>View all</Button></div>}

                {/* MATERIAL DIRECTORY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    {/* TABLE HEADER */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <Database
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                {filters.status === 'review' ? 'Materials Requiring Review' : 'Registered Materials'}
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Official material codes,
                                descriptions and units of measurement.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {formatNumber(statistics.total)} records
                        </span>

                    </div>

                    {/* SEARCH AND FILTERS */}

                    <div className="space-y-3 border-b p-4">

                        <form
                            onSubmit={submitSearch}
                            className="flex gap-2"
                        >

                            <div className="relative min-w-0 flex-1">

                                <Search
                                    size={16}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                />

                                <Input
                                    aria-label="Search materials"
                                    placeholder="Search material code or description..."
                                    value={search}
                                    maxLength={255}
                                    onChange={event =>
                                        setSearch(event.target.value)
                                    }
                                    className="pl-9"
                                />

                            </div>

                            <Button
                                type="submit"
                                variant="outline"
                                disabled={loading}
                            >
                                <Search size={15} />
                                Search
                            </Button>

                        </form>

                        <div className="flex flex-wrap items-center gap-2">

                            {/* STATUS FILTER */}

                            <select
                                aria-label="Material status"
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

                                <option value="verified">
                                    Verified
                                </option>

                                <option value="active">
                                    Active
                                </option>

                                <option value="inactive">
                                    Inactive
                                </option>

                                <option value="review">
                                    Requires Review
                                </option>
                            </select>

                            {/* MATERIAL TYPE FILTER */}

                            <select
                                aria-label="Material type"
                                value={filters.material_type}
                                disabled={loading}
                                onChange={event =>
                                    applyFilters({
                                        material_type: event.target.value,
                                    })
                                }
                                className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                            >
                                <option value="">
                                    All Types
                                </option>

                                {options.material_types.map(type => (
                                    <option key={type} value={type}>
                                        {type}
                                    </option>
                                ))}
                            </select>

                            {/* MATERIAL GROUP FILTER */}

                            <select
                                aria-label="Material group"
                                value={filters.material_group}
                                disabled={loading}
                                onChange={event =>
                                    applyFilters({
                                        material_group: event.target.value,
                                    })
                                }
                                className="h-9 max-w-full rounded-md border border-input bg-background px-3 text-xs sm:max-w-[300px]"
                            >
                                <option value="">
                                    All Groups
                                </option>

                                {options.material_groups.map(group => (
                                    <option
                                        key={group.material_group}
                                        value={group.material_group}
                                    >
                                        {group.material_group}
                                        {group.description
                                            ? ` — ${group.description}`
                                            : ''}
                                    </option>
                                ))}
                            </select>

                            {hasFilters && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={loading}
                                    onClick={clearFilters}
                                >
                                    <X size={14} />
                                    Clear
                                </Button>
                            )}

                            {/* RECORDS PER PAGE */}

                            <div className="ml-auto flex items-center gap-2">

                                <span className="text-xs text-muted-foreground">
                                    Show
                                </span>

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
                                    className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                                >
                                    <option value={25}>25</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>

                            </div>

                        </div>

                    </div>

                    {/* MATERIAL TABLE */}

                    <div
                        className={`overflow-x-auto transition-opacity ${
                            loading ? 'opacity-50' : ''
                        }`}
                        aria-busy={loading}
                    >

                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">

                                <tr>
                                    {[
                                        'Select',
                                        'Material Code',
                                        'Description',
                                        'Type',
                                        'Material Group',
                                        'Unit',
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

                                {materials.data.length === 0 ? (

                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-16 text-center"
                                        >

                                            <Database
                                                size={36}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                No matching materials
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
                                                    disabled={loading}
                                                    onClick={clearFilters}
                                                >
                                                    Clear Filters
                                                </Button>
                                            )}

                                        </td>
                                    </tr>

                                ) : (

                                    materials.data.map(material => (

                                        <tr
                                            key={material.id}
                                            className="transition-colors hover:bg-muted/50"
                                        >

                                            <td className="px-4 py-4"><input type="checkbox" aria-label={`Select ${material.material_code}`} disabled={!eligible(material)} checked={!!checked[material.id]} onChange={e => setChecked(old => { const next = {...old}; if(e.target.checked) next[material.id]=material; else delete next[material.id]; return next; })}/></td>
                                            {/* MATERIAL CODE */}

                                            <td className="whitespace-nowrap px-4 py-4">

                                                <button
                                                    type="button"
                                                    className="font-mono text-xs font-medium hover:underline"
                                                    onClick={() =>
                                                        openMaterial(material)
                                                    }
                                                >
                                                    {material.material_code}
                                                </button>

                                            </td>

                                            {/* DESCRIPTION */}

                                            <td className="min-w-[250px] max-w-[450px] px-4 py-4">

                                                <p
                                                    className="line-clamp-2 break-words text-xs font-medium"
                                                    title={material.description ?? ''}
                                                >
                                                    {material.description || 'No description'}
                                                </p>

                                            </td>

                                            {/* MATERIAL TYPE */}

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {material.material_type || '—'}
                                            </td>

                                            {/* MATERIAL GROUP */}

                                            <td className="min-w-[140px] px-4 py-4">

                                                <p className="font-mono text-xs">
                                                    {material.material_group || '—'}
                                                </p>

                                                <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                                                    {material.material_group_description || '—'}
                                                </p>

                                            </td>

                                            {/* UNIT */}

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {material.unit || '—'}
                                            </td>

                                            {/* STATUS */}

                                            <td className="whitespace-nowrap px-4 py-4">

                                                <MaterialStatus
                                                    material={material}
                                                />

                                            </td>

                                            {/* ACTION */}
                                            <td className="whitespace-nowrap px-4 py-4">
                                                <div className="flex items-center gap-1">
                                                    <Button type="button" variant="ghost" size="icon" className="size-8" title="View Material" aria-label={`View ${material.material_code}`} onClick={() => openMaterial(material)}>
                                                        <Eye size={16} />
                                                    </Button>
                                                    {material.requires_review && <Button type="button" variant="outline" size="sm" className="text-amber-700 dark:text-amber-400" onClick={() => openMaterial(material, 'verify')}><ClipboardList size={14}/> Review</Button>}
                                                    <Button type="button" variant="ghost" size="icon" className="size-8" title="Generate label" aria-label={`Label ${material.material_code}`} disabled={!eligible(material)} onClick={() => setLabelItems([material])}><ScanBarcode size={16}/></Button>
                                                    <Button type="button" variant="ghost" size="icon" className="size-8" title="Edit Material" aria-label={`Edit ${material.material_code}`} onClick={() => openMaterial(material, 'edit')}>
                                                        <Pencil size={16} />
                                                    </Button>
                                                    <Button type="button" variant="ghost" size="icon" className="size-8" title={material.is_active ? 'Deactivate Material' : 'Reactivate Material'} aria-label={`${material.is_active ? 'Deactivate' : 'Reactivate'} ${material.material_code}`} onClick={() => openMaterial(material, material.is_active ? 'deactivate' : 'reactivate')}>
                                                        {material.is_active ? <Ban size={16} /> : <RotateCcw size={16} />}
                                                    </Button>
                                                    <Button type="button" variant="ghost" size="icon" className="size-8 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400" title="Delete Material" aria-label={`Delete ${material.material_code}`} onClick={() => openMaterial(material, 'delete')}>
                                                        <Trash2 size={16} />
                                                    </Button>
                                                </div>
                                            </td>

                                        </tr>

                                    ))

                                )}

                            </tbody>

                        </table>

                    </div>

                    {/* PAGINATION FOOTER */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">

                        <p className="text-xs text-muted-foreground">
                            Showing {formatNumber(materials.from ?? 0)}
                            {'–'}
                            {formatNumber(materials.to ?? 0)}
                            {' of '}
                            {formatNumber(materials.total)} materials
                        </p>

                        <div className="flex items-center gap-1">

                            <Button
                                variant="outline"
                                size="icon"
                                className="size-8"
                                aria-label="Previous page"
                                disabled={loading || currentPage <= 1}
                                onClick={() =>
                                    applyFilters({}, currentPage - 1)
                                }
                            >
                                <ChevronLeft size={15} />
                            </Button>

                            {pageNumbers.map((page, index) => (

                                <div
                                    key={page}
                                    className="flex items-center gap-1"
                                >

                                    {index > 0
                                        && page - pageNumbers[index - 1] > 1
                                        && (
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
                                disabled={loading || currentPage >= lastPage}
                                onClick={() =>
                                    applyFilters({}, currentPage + 1)
                                }
                            >
                                <ChevronRight size={15} />
                            </Button>

                        </div>

                    </div>

                </section>

                {labelItems.length > 0 && <LabelDialog items={labelItems} onClose={() => setLabelItems([])}/>}
                {scanning && <ScanDialog onClose={() => setScanning(false)} onFound={code => { setScanning(false); setSearch(code); applyFilters({search:code,status:'all',material_type:'',material_group:''}); }}/>}
                {/* MATERIAL DETAILS MODAL */}

                {(selected || creating) && (
                    <MaterialEditor key={selected?.id ?? 'new'} material={selected} initialMode={initialMode} units={options.units ?? []}
                        onClose={() => { setSelected(null); setCreating(false); }} />
                )}

            </main>
        </>
    );
}

// ==========================================
// MATERIAL STATUS
// ==========================================

function MaterialStatus({
    material,
}: {
    material: Material;
}) {
    if (!material.is_active) {
        return (
            <span className="inline-flex items-center gap-1 rounded-md border border-red-500/20 bg-red-500/10 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                <Ban size={12} />
                Inactive
            </span>
        );
    }

    if (material.requires_review) {
        return (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <AlertCircle size={12} />
                Needs Review
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 size={12} />
            Verified
        </span>
    );
}

// ==========================================
// MATERIAL DETAILS MODAL
// ==========================================

function InfoCard({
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

type Permissions = { can_edit: boolean; can_edit_code: boolean; can_edit_unit: boolean; can_delete: boolean; can_deactivate: boolean; can_reactivate: boolean; can_verify: boolean };
type Detail = { material: Material; permissions: Permissions; deletion_blockers: string[] };
type Mode = 'view' | 'edit' | 'create' | 'delete' | 'deactivate' | 'reactivate' | 'verify';
const blank = { material_code: '', description: '', material_type: '', material_group: '', material_group_description: '', unit: '', is_active: true, requires_review: true, review_reason: '' };
function materialForm(m: Material) {
    return { material_code: m.material_code, description: m.description ?? '', material_type: m.material_type ?? '', material_group: m.material_group ?? '', material_group_description: m.material_group_description ?? '', unit: m.unit ?? '', is_active: m.is_active, requires_review: m.requires_review, review_reason: m.review_reason ?? '' };
}
function MaterialEditor({ material, onClose, initialMode, units }: { material: Material | null; onClose: () => void; initialMode: Mode; units: string[] }) {
    const [mode, setMode] = useState<Mode>(material ? initialMode : 'create');
    const [detail, setDetail] = useState<Detail | null>(null);
    const [form, setForm] = useState(material ? materialForm(material) : blank);
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [confirmed, setConfirmed] = useState(false);
    const [deleteCode, setDeleteCode] = useState('');
    const [retry, setRetry] = useState(0);
    const id = material?.id;
    const url = '/warehouseman/materials' + (id ? `/${id}` : '');
    useEffect(() => {
        if (!id) return;
        const abort = new AbortController();
        setDetail(null); setErrors({});
        fetch(url, { headers: { Accept: 'application/json' }, signal: abort.signal, cache: 'no-store' })
            .then(r => { if (!r.ok) throw new Error('Unable to load material details.'); return r.json(); })
            .then((d: Detail) => { if (!abort.signal.aborted) { setDetail(d); setForm(materialForm(d.material)); } })
            .catch(() => { if (!abort.signal.aborted) setErrors({ details: 'Unable to load material details. Please retry.' }); });
        return () => abort.abort();
    }, [id, url, retry]);
    const m = detail?.material ?? material;
    const permissions = detail?.permissions;
    const editing = mode === 'create' || mode === 'edit';
    const actionAllowed = mode === 'create'
        || (mode === 'edit' && permissions?.can_edit)
        || (mode === 'delete' && permissions?.can_delete)
        || (mode === 'deactivate' && permissions?.can_deactivate)
        || (mode === 'reactivate' && permissions?.can_reactivate)
        || (mode === 'verify' && permissions?.can_verify);

    const changeMode = (next: Mode) => { setMode(next); setErrors({}); setConfirmed(false); setDeleteCode(''); if (next === 'edit' && detail) setForm(materialForm(detail.material)); };
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || (id && !detail)) return;
        const allowed = mode === 'create' || (mode === 'edit' && permissions?.can_edit) || (mode === 'delete' && permissions?.can_delete) || (mode === 'deactivate' && permissions?.can_deactivate) || (mode === 'reactivate' && permissions?.can_reactivate) || (mode === 'verify' && permissions?.can_verify && confirmed);
        if (!allowed) return;
        if (mode === 'delete' && deleteCode !== detail?.material.material_code) return;
        if (mode === 'deactivate' && !confirmed) return;
        setBusy(true); setErrors({});
        const opts = { preserveScroll: true, onSuccess: onClose, onError: (e: Record<string,string>) => setErrors(e), onFinish: () => setBusy(false) };
        if (mode === 'create') router.post(url, form, opts);
        else if (mode === 'edit') router.put(url, form, opts);
        else if (mode === 'delete') router.delete(url, opts);
        else router.post(`${url}/${mode}`, mode === 'verify' ? { confirmed } : {}, opts);
    }
    const fields = [ ['material_code','Material Code',50,true], ['description','Description',1000,true], ['unit','Unit of Measurement',20,true], ['material_type','Material Type',20,false], ['material_group','Material Group',50,false], ['material_group_description','Material Group Description',255,false], ['review_reason','Review Reason',1000,false] ] as const;
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <section role="dialog" aria-modal="true" aria-labelledby="material-editor-title" className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl border bg-background p-5 shadow-xl">
            <header className="mb-4 flex items-center justify-between gap-3"><h2 id="material-editor-title" className="text-lg font-semibold">{{view:'Material Details',edit:'Edit Material',create:'Add Material',delete:'Delete Material',deactivate:'Deactivate Material',reactivate:'Reactivate Material',verify:'Review Material'}[mode]}</h2><Button type="button" variant="ghost" size="icon" disabled={busy} onClick={onClose} aria-label="Close"><X size={18}/></Button></header>
            {m && <div className="mb-4 flex flex-wrap items-center gap-2"><span className="font-mono text-xs">{m.material_code}</span><MaterialStatus material={m}/><span className="text-xs text-muted-foreground">{m.source}</span></div>}
            {id && !detail && !errors.details && <div className="flex justify-center py-6"><Loader size="md" /></div>}
            {errors.details && <Button variant="outline" onClick={() => setRetry(v => v+1)}>Retry</Button>}
            <form onSubmit={submit} className="space-y-4">
                {editing && <><div className="grid gap-3 sm:grid-cols-2">{fields.map(([key,label,max,required]) => <label key={key} className={`space-y-1 text-xs font-medium ${key === 'description' || key === 'review_reason' ? 'sm:col-span-2' : ''}`}><span>{label}{required ? ' *' : ''}</span>{key === 'unit' ? <select value={form.unit} required disabled={busy || (mode === 'edit' && (!detail || !permissions?.can_edit || !permissions?.can_edit_unit))} onChange={e => setForm(f => ({...f, unit: e.target.value}))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select unit of measurement</option>{Array.from(new Set([...units, ...(form.unit ? [form.unit] : [])])).sort().map(unit => <option key={unit} value={unit}>{unit}</option>)}</select> : <Input value={form[key]} maxLength={max} required={required} disabled={busy || (mode === 'edit' && (!detail || !permissions?.can_edit || (key === 'material_code' && !permissions?.can_edit_code) ))} onChange={e => setForm(f => ({...f,[key]:e.target.value}))}/>}</label>)}</div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} disabled={busy || mode === 'edit'} onChange={e => setForm(f => ({...f,is_active:e.target.checked}))}/> Active</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.requires_review} disabled={busy || mode === 'create' || !!detail?.material.requires_review} onChange={e => setForm(f => ({...f,requires_review:e.target.checked}))}/> Requires Review</label>
                <p className="text-xs text-muted-foreground">Use the dedicated Deactivate or Reactivate action to change an existing material’s active status. New materials and changes to code, description or unit require verification. Use the separate Verify action to clear review status.</p></>}
                {mode === 'view' && m && <><div className="grid gap-3 sm:grid-cols-2">{fields.map(([key,label]) => <InfoCard key={key} label={label} value={m[key]}/>)}<InfoCard label="Imported On" value={formatDate(m.imported_at)}/></div>{detail?.deletion_blockers.length ? <p className="text-xs text-muted-foreground">{detail.deletion_blockers.join(' ')} Code and unit changes and deletion are restricted.</p> : null}</>}
                {mode === 'delete' && <div className="space-y-3 rounded-md border border-red-500/30 p-4">
                    <p className="text-sm font-semibold text-red-600 dark:text-red-400">This action cannot be undone.</p>
                    <p className="text-sm">{m?.description || 'No description'}</p>
                    <p className="text-sm">Permanently remove this unused material from the Material Master.</p>
                    <label className="block space-y-2 text-sm">Type <strong>{m?.material_code}</strong> to confirm deletion.
                        <Input value={deleteCode} onChange={e => setDeleteCode(e.target.value)} disabled={busy || !detail || !actionAllowed} autoComplete="off" placeholder="Enter material code" />
                    </label>
                </div>}
                {mode === 'deactivate' && <div className="space-y-3 rounded-md border border-amber-500/30 p-4">
                    <p className="text-sm font-semibold">{m?.description || 'No description'}</p>
                    <p className="text-sm">This material will no longer be eligible for new stock allocation. Existing records and transaction history will be retained.</p>
                    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy || !detail || !actionAllowed} onChange={e => setConfirmed(e.target.checked)}/> I understand the effects of deactivating this material.</label>
                </div>}
                {mode === 'reactivate' && <p className="text-sm">Reactivate this material? Existing review requirements will remain.</p>}
                {mode === 'verify' && m && <>
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3"><p className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400"><AlertCircle size={16}/> Reason for review</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{m.review_reason || 'No specific reason recorded. Check the material details against an authorized reference.'}</p></div>
                    <div className="grid gap-3 sm:grid-cols-2"><InfoCard label="Material Code" value={m.material_code}/><InfoCard label="Unit of Measurement" value={m.unit}/><div className="sm:col-span-2"><InfoCard label="Description" value={m.description}/></div><InfoCard label="Material Type" value={m.material_type}/><InfoCard label="Material Group" value={m.material_group}/></div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"><p className="text-xs text-muted-foreground">Incorrect or missing information? Edit and save the material first, then reopen Review.</p><Button type="button" size="sm" variant="outline" disabled={busy || !permissions?.can_edit} onClick={() => changeMode('edit')}><Pencil size={14}/> Correct Details</Button></div>
                    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy || !detail || !permissions?.can_verify} onChange={e => setConfirmed(e.target.checked)}/> I have checked the material code, description and unit against an authorized reference.</label>
                </>}

                {detail && mode !== 'view' && !actionAllowed && <p role="alert" className="text-xs text-amber-600">This action is not permitted for this material. {mode === 'delete' ? detail.deletion_blockers.join(' ') : ''}</p>}
                {Object.entries(errors).map(([key,value]) => <p role="alert" key={key} className="text-xs text-red-600 dark:text-red-400">{String(value)}</p>)}
                <footer className="flex flex-wrap justify-end gap-2 border-t pt-4">
                    {mode === 'view' ? <><Button type="button" variant="outline" onClick={onClose}>Close</Button><Button type="button" variant="outline" disabled={!permissions?.can_edit} onClick={() => changeMode('edit')}><Pencil size={15}/> Edit</Button>{permissions?.can_verify && <Button type="button" onClick={() => changeMode('verify')}>Verify</Button>}{permissions?.can_deactivate && <Button type="button" variant="outline" onClick={() => changeMode('deactivate')}>Deactivate</Button>}{permissions?.can_reactivate && <Button type="button" variant="outline" onClick={() => changeMode('reactivate')}>Reactivate</Button>}<Button type="button" variant="destructive" disabled={!permissions?.can_delete} onClick={() => changeMode('delete')}>Delete</Button></> : <><Button type="button" variant="outline" disabled={busy} onClick={() => mode === 'create' ? onClose() : changeMode('view')}>Cancel</Button><Button type="submit" variant={mode === 'delete' ? 'destructive' : 'default'} disabled={busy || !actionAllowed || ((mode === 'verify' || mode === 'deactivate') && !confirmed) || (mode === 'delete' && deleteCode !== detail?.material.material_code) || (!!id && !detail)}>{busy ? <Loader size="sm" className="text-current dark:text-current"/> : editing ? 'Save Material' : mode === 'delete' ? 'Permanently Delete' : mode === 'deactivate' ? 'Deactivate Material' : mode === 'verify' ? 'Verify Material' : 'Confirm'}</Button></>}
                </footer>
            </form>
        </section>
    </div>;
}


function Barcode({value}:{value:string}) {
    const ref = useRef<SVGSVGElement>(null);
    const [error,setError] = useState(false);
    useEffect(() => { try { if(ref.current) JsBarcode(ref.current,value,{format:'CODE128',height:52,margin:12,displayValue:true,fontSize:14}); setError(false); } catch { setError(true); } },[value]);
    return <><svg ref={ref} className="mx-auto max-w-full" aria-label={`Barcode ${value}`}/>{error && <p role="alert">This code cannot be encoded as Code 128. Choose QR Code.</p>}</>;
}
function LabelDialog({items,onClose}:{items:Material[];onClose:()=>void}) {
    const [format,setFormat]=useState<'barcode'|'qr'>('barcode');
    const [copies,setCopies]=useState(1);
    const [error,setError]=useState('');
    const ref=useRef<HTMLDivElement>(null);
    const supported= format==='qr' || items.every(m=>/^[\x20-\x7e]+$/.test(m.material_code));
    function output(print:boolean){
        if(!ref.current || !supported)return;
        const escape=(v:string)=>v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
        const labels=Array.from(ref.current.children).flatMap(el=>Array.from({length:copies},()=>el.outerHTML)).join('');
        const html=`<!doctype html><html><head><meta charset="utf-8"><title>${escape('Motolite material labels')}</title><style>body{font:12px Arial;color:#111;margin:12px}.label{display:inline-flex;vertical-align:top;flex-direction:column;align-items:center;justify-content:center;width:70mm;min-height:38mm;border:1px solid #aaa;padding:3mm;margin:2mm;box-sizing:border-box;break-inside:avoid;text-align:center;overflow-wrap:anywhere}.label svg{max-width:100%;height:auto}.label p{margin:3px 0}</style></head><body>${labels}</body></html>`;
        if(print){const win=window.open('','_blank');if(!win){setError('Allow pop-ups to print labels.');return;}win.document.write(html);win.document.close();win.focus();win.print();}
        else {const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));const a=document.createElement('a');a.href=url;a.download='motolite-material-labels.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    }
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Material labels" className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-lg border bg-background p-5"><header className="flex items-center justify-between"><h2 className="text-lg font-semibold">Material Labels</h2><Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X size={18}/></Button></header><p className="mb-4 text-sm text-muted-foreground">Print identification labels using existing material codes.</p><div className="flex gap-2"><Button variant={format==='barcode'?'default':'outline'} onClick={()=>setFormat('barcode')}>Barcode</Button><Button variant={format==='qr'?'default':'outline'} onClick={()=>setFormat('qr')}>QR Code</Button></div><div ref={ref} className="my-4 grid gap-3 sm:grid-cols-2">{items.map(m=><div key={m.id} className="label rounded-md border bg-white p-3 text-center text-black" style={{overflowWrap:'anywhere'}}><p style={{fontWeight:700,color:'#ce1026'}}>MOTOLITE ENERGY SOLUTIONS</p><p>{m.description || 'Material'}</p>{format==='barcode'?<Barcode value={m.material_code}/>:<QRCodeSVG value={m.material_code} size={112} marginSize={4} style={{margin:'8px auto'}}/>}<p>{m.material_code} · {m.unit || '—'}</p></div>)}</div><label className="flex items-center gap-3 text-sm">Copies per material<Input className="w-24" type="number" min={1} max={100} value={copies} onChange={e=>setCopies(Math.max(1,Math.min(100,Math.floor(Number(e.target.value)||1))))}/></label>{!supported&&<p className="text-sm text-red-600">Some codes require QR format.</p>}{error&&<p role="alert">{error}</p>}<footer className="mt-4 flex flex-wrap justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={onClose}>Close</Button><Button variant="outline" disabled={!supported} onClick={()=>output(false)}><Download size={16}/> Download labels</Button><Button disabled={!supported} onClick={()=>output(true)}><Printer size={16}/> Print labels</Button></footer></section></div>;
}
function ScanDialog({onClose,onFound}:{onClose:()=>void;onFound:(code:string)=>void}) {
    const video=useRef<HTMLVideoElement>(null);
    const [code,setCode]=useState(''); const [camera,setCamera]=useState(false); const [error,setError]=useState('');
    useEffect(()=>{if(!camera || !video.current)return;let cancelled=false;let controls:{stop:()=>void}|undefined;const reader=new BrowserMultiFormatReader();reader.decodeFromVideoDevice(undefined,video.current,(result,_err,ctl)=>{if(result&&!cancelled){cancelled=true;ctl.stop();setCode(result.getText());setCamera(false);}}).then(c=>{controls=c;if(cancelled)c.stop();}).catch(()=>{if(!cancelled){setError('Camera unavailable. Enter the material code or use a handheld scanner.');setCamera(false);}});return()=>{cancelled=true;controls?.stop();};},[camera]);
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Scan material" className="w-full max-w-md space-y-4 rounded-lg border bg-background p-5"><header className="flex items-center justify-between"><h2 className="text-lg font-semibold">Scan Material</h2><Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X size={18}/></Button></header><div className="rounded-lg border bg-muted/30 p-4 text-center">{camera?<video ref={video} className="w-full rounded-md" autoPlay muted playsInline/>:<ScanBarcode className="mx-auto size-12 text-muted-foreground"/>}<Button variant="outline" className="mt-3" onClick={()=>{setError('');setCamera(v=>!v);}}>{camera?'Stop camera':'Use camera'}</Button></div>{error&&<p role="alert" className="text-sm text-muted-foreground">{error}</p>}<form className="space-y-3" onSubmit={e=>{e.preventDefault();if(code.trim())onFound(code.trim());}}><label className="text-sm">Material code<Input autoFocus value={code} onChange={e=>setCode(e.target.value)} placeholder="Scan or enter material code"/></label><Button className="w-full" disabled={!code.trim()} type="submit">Find Material</Button></form></section></div>;
}

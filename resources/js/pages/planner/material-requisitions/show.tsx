import { Card } from '@/components/ui/card';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import {
    ArrowLeft,
    ClipboardList,
    Pencil,
    Save,
    Send,
    Trash2,
    AlertCircle,
    CheckCircle2,
    Search,
    Ban,
    Lock,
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

type Material = {
    id: number;
    material_code: string | null;
    description: string;
    quantity: string;
    unit: string;
    remaining_quantity: string;
    validation_status: string;
    is_verified: boolean;
    is_manual_pr: boolean;
    can_request: boolean;
    can_submit: boolean;
};

type RequisitionItem = {
    id: number;
    project_bom_item_id: number;
    material_code: string | null;
    description: string;
    unit: string;
    bom_quantity: string;
    requested_quantity: string;
    available_quantity: string | null;
    allocated_quantity: string;
    is_verified: boolean;
    is_manual_pr: boolean;
    validation_status: string;
    availability_status: string;
    remarks: string | null;
    warehouse_remarks: string | null;
};

type Requisition = {
    id: number;
    requisition_code: string;
    status: string;
    required_date: string | null;
    remarks: string | null;
    warehouse_remarks: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    allocated_at: string | null;
    created_at: string;

    requester: {
        id: number;
        name: string;
    } | null;

    reviewer: {
        id: number;
        name: string;
    } | null;

    items: RequisitionItem[];
};

type PageProps = {
    project: Project;
    requisition: Requisition;
    can_edit: boolean;
    materials: Material[];
    errors?: Record<string, string>;
};

type DraftItem = {
    project_bom_item_id: number;
    requested_quantity: string;
    remarks: string;
};

type DraftForm = {
    required_date: string;
    remarks: string;
    items: DraftItem[];
};

// ==========================================
// LABELS
// ==========================================

const validationLabels: Record<string, string> = {
    verified: 'Verified',
    manual_pr: 'Manual PR',
    pending_master: 'Pending Master List',
    description_mismatch: 'Description Review',
    unit_mismatch: 'Unit Review',
    unknown_code: 'Unknown Code',
    missing_code: 'Missing Code',
    inactive: 'Inactive Material',
    needs_review: 'Needs Review',
    invalid_data: 'Invalid Data',
    not_checked: 'Not Checked',
};

const statusStyles: Record<string, string> = {
    draft:
        'bg-muted text-muted-foreground',

    submitted:
        'bg-blue-500/10 text-blue-700 dark:text-blue-400',

    under_review:
        'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',

    partially_available:
        'bg-amber-500/10 text-amber-700 dark:text-amber-400',

    unavailable:
        'bg-red-500/10 text-red-700 dark:text-red-400',

    available:
        'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    allocated:
        'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',

    cancelled:
        'bg-muted text-muted-foreground',
};

function formatLabel(value: string) {
    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function formatQuantity(value: string | number | null) {
    if (value === null) return '—';

    return String(value)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '');
}

function formatDate(value: string | null) {
    if (!value) return '—';

    const date = new Date(value.slice(0, 10) + 'T00:00:00');

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function validQuantity(value: string, maximum: string) {
    return /^\d+(\.\d{1,4})?$/.test(value.trim())
        && Number(value) >= 0.0001
        && Number(value) <= Number(maximum);
}

// ==========================================
// REQUISITION DETAILS
// ==========================================

export default function MaterialRequisitionShow() {
    const {
        project,
        requisition,
        can_edit,
        materials = [],
        errors = {},
    } = usePage<PageProps>().props;

    const baseUrl =
        `/planner/projects/${project.id}/requisitions`;

    const url = `${baseUrl}/${requisition.id}`;

    const [editing, setEditing] = useState(false);
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(false);

    const [action, setAction] = useState<
        'submit' | 'delete' | 'cancel' | null
    >(null);

    const [reason, setReason] = useState('');

    const form = useForm<DraftForm>({
        required_date: requisition.required_date ?? '',
        remarks: requisition.remarks ?? '',
        items: requisition.items.map(item => ({
            project_bom_item_id: item.project_bom_item_id,
            requested_quantity: formatQuantity(
                item.requested_quantity
            ),
            remarks: item.remarks ?? '',
        })),
    });

    const isDraft = requisition.status === 'draft';

    const verifiedCount = requisition.items.filter(
        item => item.is_verified && !item.is_manual_pr
    ).length;

    const manualCount = requisition.items.filter(
        item => item.is_manual_pr
    ).length;

    const reviewCount = requisition.items.filter(
        item => !item.is_verified && !item.is_manual_pr
    ).length;

    // Use current backend material eligibility,
    // rather than relying only on saved snapshots.

    const canSubmit =
        isDraft
        && can_edit
        && requisition.items.length > 0
        && requisition.items.every(item => {
            const material = materials.find(
                m => m.id === item.project_bom_item_id
            );

            return material?.can_submit === true
                && validQuantity(
                    String(item.requested_quantity),
                    material.remaining_quantity
                );
        });

    const canCancel =
        ['draft', 'submitted'].includes(requisition.status)
        && requisition.items.every(
            item => Number(item.allocated_quantity) === 0
        );

    const selectedIds = new Set(
        form.data.items.map(
            item => item.project_bom_item_id
        )
    );

    const invalidDraft = form.data.items.some(item => {
        const material = materials.find(
            m => m.id === item.project_bom_item_id
        );

        return !material || !validQuantity(
            item.requested_quantity,
            material.remaining_quantity
        );
    });

    const filteredItems = requisition.items.filter(item =>
        `${item.material_code ?? ''} ${item.description}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())
    );

    const filteredMaterials = materials.filter(material =>
        `${material.material_code ?? ''} ${material.description}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())
    );

    // ==========================================
    // EDIT DRAFT
    // ==========================================

    function openEdit() {
        form.clearErrors();

        form.setData({
            required_date:
                requisition.required_date ?? '',

            remarks:
                requisition.remarks ?? '',

            items: requisition.items.map(item => ({
                project_bom_item_id:
                    item.project_bom_item_id,

                requested_quantity:
                    formatQuantity(item.requested_quantity),

                remarks: item.remarks ?? '',
            })),
        });

        setSearch('');
        setEditing(true);
    }

    function toggleMaterial(material: Material) {
        if (form.processing) return;

        if (selectedIds.has(material.id)) {
            form.setData(
                'items',
                form.data.items.filter(
                    item =>
                        item.project_bom_item_id !== material.id
                )
            );

            return;
        }

        if (!material.can_request) return;

        form.setData('items', [
            ...form.data.items,
            {
                project_bom_item_id: material.id,
                requested_quantity: formatQuantity(
                    material.remaining_quantity
                ),
                remarks: '',
            },
        ]);
    }

    function updateQuantity(id: number, value: string) {
        form.setData(
            'items',
            form.data.items.map(item =>
                item.project_bom_item_id === id
                    ? {
                        ...item,
                        requested_quantity: value,
                    }
                    : item
            )
        );
    }

    function saveDraft(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (
            !can_edit
            || form.processing
            || !form.data.items.length
            || invalidDraft
        ) return;

        form.put(url, {
            preserveScroll: true,
            onSuccess: () => {
                setEditing(false);
                setSearch('');
            },
        });
    }

    // ==========================================
    // REQUISITION ACTIONS
    // ==========================================

    function executeAction() {
        if (busy || !action) return;

        if (action === 'submit' && !canSubmit) return;
        if (action === 'delete' && !isDraft) return;
        if (action === 'cancel' && !canCancel) return;
        if (action === 'cancel' && !reason.trim()) return;

        setBusy(true);

        const options = {
            preserveScroll: true,

            onSuccess: () => {
                setAction(null);
                setReason('');
            },

            onFinish: () => setBusy(false),
        };

        if (action === 'submit') {
            router.post(`${url}/submit`, {}, options);
        }

        if (action === 'delete') {
            router.delete(url, options);
        }

        if (action === 'cancel') {
            router.post(
                `${url}/cancel`,
                { reason: reason.trim() },
                options
            );
        }
    }

    return (
        <>
            <Head title={requisition.requisition_code}/>

            <PageContainer>

                {/* BACK NAVIGATION */}

                <Button variant="ghost" size="sm" asChild>
                    <Link href={baseUrl}>
                        <ArrowLeft size={16}/>
                        Back to Requisitions
                    </Link>
                </Button>

                {/* PAGE HEADER */}

                <PageHeader eyebrow="Field Operations" title={requisition.requisition_code} description="Material Requisition" actions={<> <span className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        statusStyles[requisition.status]
                        ?? 'bg-muted text-muted-foreground'
                    }`}>
                        {formatLabel(requisition.status)}
                    </span> </>} />
<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard title="Requested Materials" value={requisition.items.length} icon={ClipboardList} /><StatCard title="Verified" value={verifiedCount} icon={CheckCircle2} /><StatCard title="Requires Review" value={reviewCount} icon={AlertCircle} /><StatCard title="Manual PR" value={manualCount} icon={ClipboardList} /></section>


                {/* PROJECT INFORMATION */}

                <Card className="block gap-0 shadow-none rounded-lg border bg-card p-4">

                    <p className="font-mono text-xs text-muted-foreground">
                        {project.project_code}
                    </p>

                    <h2 className="mt-1 text-base font-semibold">
                        {project.project_name}
                    </h2>

                    <div className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4">

                        <Info
                            label="Requested By"
                            value={requisition.requester?.name ?? '—'}
                        />

                        <Info
                            label="Required Date"
                            value={formatDate(requisition.required_date)}
                        />

                        <Info
                            label="Submitted On"
                            value={formatDate(requisition.submitted_at)}
                        />

                        <Info
                            label="Warehouse Reviewer"
                            value={requisition.reviewer?.name ?? '—'}
                        />

                    </div>

                </Card>

                {/* EDIT DRAFT */}

                {editing ? (

                    <form
                        onSubmit={saveDraft}
                        className="space-y-4"
                    >

                        <Card className="block gap-0 shadow-none space-y-4 rounded-lg border bg-card p-4">

                            <h2 className="text-sm font-semibold">
                                Edit Material Requisition
                            </h2>

                            <div className="space-y-2">
                                <label
                                    htmlFor="required-date"
                                    className="text-xs font-medium"
                                >
                                    Required Date
                                </label>

                                <Input
                                    id="required-date"
                                    type="date"
                                    value={form.data.required_date}
                                    disabled={form.processing}
                                    onChange={event =>
                                        form.setData(
                                            'required_date',
                                            event.target.value
                                        )
                                    }
                                />
                            </div>

                            <div className="space-y-2">
                                <label
                                    htmlFor="remarks"
                                    className="text-xs font-medium"
                                >
                                    Remarks
                                </label>

                                <textarea
                                    id="remarks"
                                    rows={3}
                                    maxLength={2000}
                                    value={form.data.remarks}
                                    disabled={form.processing}
                                    onChange={event =>
                                        form.setData(
                                            'remarks',
                                            event.target.value
                                        )
                                    }
                                    className="w-full rounded-md border border-input bg-background p-3 text-sm"
                                />
                            </div>

                        </Card>

                        <Card className="block gap-0 py-0 shadow-none overflow-hidden rounded-lg border bg-card">

                            <div className="space-y-3 border-b p-4">

                                <div className="flex items-center justify-between">
                                    <h2 className="text-sm font-semibold">
                                        Select BOM Materials
                                    </h2>

                                    <span className="text-xs text-muted-foreground">
                                        {form.data.items.length} selected
                                    </span>
                                </div>

                                <div className="relative">
                                    <Search
                                        size={16}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                    />

                                    <Input
                                        placeholder="Search materials..."
                                        aria-label="Search materials"
                                        className="pl-9"
                                        value={search}
                                        onChange={event =>
                                            setSearch(event.target.value)
                                        }
                                    />
                                </div>

                            </div>

                            {/* STALE BOM WARNING */}

                            {form.data.items.some(item =>
                                !materials.some(
                                    m => m.id === item.project_bom_item_id
                                )
                            ) && (
                                <div className="space-y-2 border-b bg-amber-500/5 p-4">

                                    <p className="text-xs text-amber-600">
                                        Some selected materials belong
                                        to an outdated BOM revision.
                                        Remove them and select materials
                                        from the current BOM.
                                    </p>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={form.processing}
                                        onClick={() =>
                                            form.setData(
                                                'items',
                                                form.data.items.filter(
                                                    item =>
                                                        materials.some(
                                                            m => m.id === item.project_bom_item_id
                                                        )
                                                )
                                            )
                                        }
                                    >
                                        Remove Outdated Materials
                                    </Button>

                                </div>
                            )}

                            <div className="max-h-[55vh] overflow-auto">

                                <table className="w-full text-left text-xs">

                                    <thead className="sticky top-0 bg-muted">
                                        <tr>
                                            {[
                                                'Select',
                                                'Material',
                                                'Remaining',
                                                'Request Qty',
                                                'Unit',
                                                'Validation',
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

                                        {filteredMaterials.map(material => {

                                            const selected =
                                                selectedIds.has(material.id);

                                            const item =
                                                form.data.items.find(
                                                    item =>
                                                        item.project_bom_item_id
                                                        === material.id
                                                );

                                            return (
                                                <tr key={material.id}>

                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="checkbox"
                                                            checked={selected}
                                                            aria-label={`Select ${material.description}`}
                                                            disabled={
                                                                form.processing
                                                                || (!selected && !material.can_request)
                                                            }
                                                            onChange={() =>
                                                                toggleMaterial(material)
                                                            }
                                                            className="size-4 accent-primary"
                                                        />
                                                    </td>

                                                    <td className="min-w-[220px] px-3 py-3">

                                                        <p className="font-mono text-muted-foreground">
                                                            {material.material_code || 'Missing Code'}
                                                        </p>

                                                        <p className="mt-1 font-medium">
                                                            {material.description}
                                                        </p>

                                                    </td>

                                                    <td className="px-3 py-3 tabular-nums">
                                                        {formatQuantity(material.remaining_quantity)}
                                                    </td>

                                                    <td className="px-3 py-3">

                                                        <Input
                                                            type="number"
                                                            min="0.0001"
                                                            step="0.0001"
                                                            max={material.remaining_quantity}
                                                            value={item?.requested_quantity ?? ''}
                                                            disabled={!selected || form.processing}
                                                            aria-label={`Quantity for ${material.description}`}
                                                            onChange={event =>
                                                                updateQuantity(
                                                                    material.id,
                                                                    event.target.value
                                                                )
                                                            }
                                                            className="h-8 w-24 text-xs"
                                                        />

                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {material.unit}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <ValidationBadge
                                                            status={material.validation_status}
                                                        />
                                                    </td>

                                                </tr>
                                            );
                                        })}

                                        {!filteredMaterials.length && (
                                            <tr>
                                                <td
                                                    colSpan={6}
                                                    className="p-8 text-center text-muted-foreground"
                                                >
                                                    No matching materials.
                                                </td>
                                            </tr>
                                        )}

                                    </tbody>

                                </table>

                            </div>

                        </Card>

                        {invalidDraft && (
                            <p className="text-xs text-red-600">
                                Correct invalid quantities or outdated
                                BOM materials before saving.
                            </p>
                        )}

                        {Object.entries(form.errors).map(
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
                                type="button"
                                variant="outline"
                                disabled={form.processing}
                                onClick={() => {
                                    setEditing(false);
                                    setSearch('');
                                    form.clearErrors();
                                }}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="submit"
                                loading={form.processing}
                                disabled={
                                    form.processing
                                    || !form.data.items.length
                                    || invalidDraft
                                }
                            >
                                <Save size={16}/>

                                {form.processing
                                    ? 'Saving...'
                                    : 'Save Changes'}
                            </Button>

                        </div>

                    </form>

                ) : (

                    <>

                        {/* REQUESTED MATERIALS */}

                        <Card className="block gap-0 py-0 shadow-none min-w-0 overflow-hidden rounded-lg border bg-card">

                            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                                <div>

                                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                                        <ClipboardList size={17}/>
                                        Requested Materials
                                    </h2>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {requisition.items.length} materials
                                    </p>

                                </div>

                                {can_edit && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={openEdit}
                                    >
                                        <Pencil size={14}/>
                                        Edit Draft
                                    </Button>
                                )}

                            </div>

                            <div className="flex flex-wrap gap-4 border-b bg-muted/30 px-4 py-3 text-xs">

                                <span className="text-emerald-600">
                                    {verifiedCount} verified
                                </span>

                                <span className="text-amber-600">
                                    {reviewCount} requires review
                                </span>

                                <span className="text-muted-foreground">
                                    {manualCount} Manual PR
                                </span>

                            </div>

                            <div className="border-b p-4">
                                <Input
                                    placeholder="Search requested materials..."
                                    aria-label="Search requested materials"
                                    value={search}
                                    onChange={event =>
                                        setSearch(event.target.value)
                                    }
                                />
                            </div>

                            <div className="overflow-x-auto">

                                <table className="w-full text-left text-xs">

                                    <thead className="bg-muted/50 text-muted-foreground">

                                        <tr>
                                            {[
                                                'Material',
                                                'BOM Qty',
                                                'Requested',
                                                'Available',
                                                'Allocated',
                                                'Unit',
                                                'Validation',
                                                'Availability',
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

                                        {filteredItems.map(item => (
                                            <tr
                                                key={item.id}
                                                className="hover:bg-muted/30"
                                            >

                                                <td className="min-w-[220px] px-3 py-3">

                                                    <p className="font-mono text-muted-foreground">
                                                        {item.material_code || 'Missing Code'}
                                                    </p>

                                                    <p className="mt-1 font-medium">
                                                        {item.description}
                                                    </p>

                                                    {item.warehouse_remarks && (
                                                        <p className="mt-1 text-muted-foreground">
                                                            {item.warehouse_remarks}
                                                        </p>
                                                    )}

                                                </td>

                                                <td className="px-3 py-3 tabular-nums">
                                                    {formatQuantity(item.bom_quantity)}
                                                </td>

                                                <td className="px-3 py-3 font-medium tabular-nums">
                                                    {formatQuantity(item.requested_quantity)}
                                                </td>

                                                <td className="px-3 py-3 tabular-nums">
                                                    {formatQuantity(item.available_quantity)}
                                                </td>

                                                <td className="px-3 py-3 tabular-nums">
                                                    {formatQuantity(item.allocated_quantity)}
                                                </td>

                                                <td className="px-3 py-3">
                                                    {item.unit}
                                                </td>

                                                <td className="px-3 py-3">
                                                    <ValidationBadge
                                                        status={item.validation_status}
                                                    />
                                                </td>

                                                <td className="px-3 py-3">
                                                    <span className={`whitespace-nowrap rounded-md px-2 py-1 ${
                                                        statusStyles[item.availability_status]
                                                        ?? 'bg-muted text-muted-foreground'
                                                    }`}>
                                                        {formatLabel(item.availability_status)}
                                                    </span>
                                                </td>

                                            </tr>
                                        ))}

                                        {!filteredItems.length && (
                                            <tr>
                                                <td
                                                    colSpan={8}
                                                    className="p-10 text-center text-muted-foreground"
                                                >
                                                    No matching materials.
                                                </td>
                                            </tr>
                                        )}

                                    </tbody>

                                </table>

                            </div>

                            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
                                Showing {filteredItems.length} of {requisition.items.length} materials
                            </div>

                        </Card>

                        {/* REMARKS */}

                        <Card className="block gap-0 shadow-none space-y-4 rounded-lg border bg-card p-4">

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
                                    {requisition.warehouse_remarks || 'No warehouse remarks yet.'}
                                </p>
                            </div>

                        </Card>

                        {/* SUBMISSION READINESS */}

                        {isDraft && !canSubmit && (
                            <section className="flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">

                                <AlertCircle
                                    size={18}
                                    className="mt-0.5 shrink-0 text-amber-600"
                                />

                                <div>
                                    <h2 className="text-sm font-medium">
                                        Requisition Not Ready for Submission
                                    </h2>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Review material eligibility,
                                        remaining quantities and the
                                        current BOM revision before
                                        submitting to Warehouse.
                                        Manual PR requires a separate
                                        procurement process.
                                    </p>
                                </div>

                            </section>
                        )}

                        {canSubmit && (
                            <section className="flex items-start gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">

                                <CheckCircle2
                                    size={18}
                                    className="shrink-0 text-emerald-600"
                                />

                                <div>
                                    <h2 className="text-sm font-medium">
                                        Ready for Submission
                                    </h2>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Selected materials meet the current
                                        submission requirements.
                                        Warehouse availability has not
                                        yet been checked.
                                    </p>
                                </div>

                            </section>
                        )}

                        {!isDraft && (
                            <section className="flex items-center gap-2 rounded-lg border bg-muted/30 p-4 text-xs text-muted-foreground">
                                <Lock size={16}/>
                                This requisition is read-only.
                            </section>
                        )}

                        {/* ACTION BUTTONS */}

                        <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">

                            <div className="flex flex-wrap gap-2">

                                {isDraft && (
                                    <Button
                                        variant="outline"
                                        className="text-red-600"
                                        disabled={busy}
                                        onClick={() => setAction('delete')}
                                    >
                                        <Trash2 size={15}/>
                                        Delete Draft
                                    </Button>
                                )}

                                {canCancel && !isDraft && (
                                    <Button
                                        variant="outline"
                                        disabled={busy}
                                        onClick={() => {
                                            setReason('');
                                            setAction('cancel');
                                        }}
                                    >
                                        <Ban size={15}/>
                                        Cancel Requisition
                                    </Button>
                                )}

                            </div>

                            {isDraft && (
                                <Button
                                    disabled={!canSubmit || busy}
                                    onClick={() => setAction('submit')}
                                >
                                    <Send size={16}/>
                                    Submit to Warehouse
                                </Button>
                            )}

                        </footer>

                    </>

                )}

                {/* SERVER ERRORS */}

                {Object.keys(errors).length > 0 && !editing && (
                    <div
                        role="alert"
                        className="space-y-1 rounded-lg border border-red-500/20 p-4"
                    >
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
                    </div>
                )}

                {/* CONFIRMATION MODAL */}

                {action && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="action-title"
                            className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5 shadow-xl"
                        >

                            <h2
                                id="action-title"
                                className="text-lg font-semibold"
                            >
                                {action === 'submit'
                                    ? 'Submit Material Requisition'
                                    : action === 'delete'
                                        ? 'Delete Draft'
                                        : 'Cancel Requisition'}
                            </h2>

                            <p className="text-sm text-muted-foreground">
                                {action === 'submit'
                                    ? 'Submit this requisition to Warehouse for material availability checking? The request will become read-only and its BOM will be protected from modification.'
                                    : action === 'delete'
                                        ? 'Permanently remove this unsubmitted draft? The original BOM will remain unchanged.'
                                        : 'Cancel this requisition? Its history will be retained.'}
                            </p>

                            {action === 'cancel' && (
                                <div className="space-y-2">

                                    <label
                                        htmlFor="cancel-reason"
                                        className="text-xs font-medium"
                                    >
                                        Cancellation Reason
                                    </label>

                                    <textarea
                                        id="cancel-reason"
                                        rows={3}
                                        maxLength={2000}
                                        value={reason}
                                        disabled={busy}
                                        onChange={event =>
                                            setReason(event.target.value)
                                        }
                                        className="w-full rounded-md border border-input bg-background p-3 text-sm"
                                    />

                                </div>
                            )}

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
                                    disabled={busy}
                                    onClick={() => setAction(null)}
                                >
                                    Back
                                </Button>

                                <Button
                                    variant={
                                        action === 'delete'
                                        || action === 'cancel'
                                            ? 'destructive'
                                            : 'default'
                                    }
                                    disabled={
                                        busy
                                        || (action === 'cancel' && !reason.trim())
                                    }
                                    loading={busy} onClick={executeAction}
                                >
                                    {busy
                                        ? 'Processing...'
                                        : action === 'submit'
                                            ? 'Confirm Submission'
                                            : action === 'delete'
                                                ? 'Delete Draft'
                                                : 'Confirm Cancellation'}
                                </Button>

                            </div>

                        </section>

                    </div>
                )}

            </PageContainer>
        </>
    );
}

// ==========================================
// INFORMATION COMPONENT
// ==========================================

function Info({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div>
            <p className="text-xs text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 break-words text-sm font-medium">
                {value}
            </p>
        </div>
    );
}

// ==========================================
// VALIDATION BADGE
// ==========================================

function ValidationBadge({
    status,
}: {
    status: string;
}) {
    const verified = status === 'verified';
    const manual = status === 'manual_pr';

    const danger = [
        'inactive',
        'unknown_code',
        'invalid_data',
    ].includes(status);

    const styles = verified
        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
        : manual
            ? 'border-border bg-muted text-muted-foreground'
            : danger
                ? 'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400'
                : 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400';

    return (
        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${styles}`}>

            {verified
                ? <CheckCircle2 size={12}/>
                : !manual
                    ? <AlertCircle size={12}/>
                    : null}

            {validationLabels[status] ?? 'Not Checked'}

        </span>
    );
}
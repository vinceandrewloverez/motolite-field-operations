import { Card } from '@/components/ui/card';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import {
    ArrowLeft,
    ClipboardList,
    Search,
    Save,
    AlertCircle,
    CheckCircle2,
    FileSpreadsheet,
    X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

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
    requested_quantity: string;
    allocated_quantity: string;
    remaining_quantity: string;
    validation_status: string;
    is_verified: boolean;
    is_manual_pr: boolean;
    code_verified?: boolean;
    can_request: boolean;
    can_submit: boolean;
    master_description?: string | null;
    master_unit?: string | null;
    document?: {
        id: number;
        title: string;
        revision: number;
    };
};

type PageProps = {
    project: Project;
    materials: Material[];
};

type RequestItem = {
    project_bom_item_id: number;
    requested_quantity: string;
    remarks: string;
};

type RequisitionForm = {
    required_date: string;
    remarks: string;
    items: RequestItem[];
};

const validationLabels: Record<string, string> = {
    verified: 'Verified',
    manual_pr: 'Manual PR',
    pending_master: 'Pending Master List',
    description_mismatch: 'Description Review',
    unit_mismatch: 'Unit Review',
    unknown_code: 'Unknown Code',
    missing_code: 'Missing Code',
    inactive: 'Inactive',
    needs_review: 'Needs Review',
    invalid_data: 'Invalid Data',
    not_checked: 'Not Checked',
};

function formatQuantity(value: string | number) {
    return String(value)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '');
}

function validQuantity(value: string, maximum: string) {
    if (!/^\d+(\.\d{1,4})?$/.test(value.trim())) {
        return false;
    }

    const quantity = Number(value);

    return Number.isFinite(quantity)
        && quantity >= 0.0001
        && quantity <= Number(maximum);
}

export default function CreateMaterialRequisition() {
    const props = usePage<PageProps>().props;
    return <PageContainer><MaterialRequisitionForm {...props} /></PageContainer>;
}

export function MaterialRequisitionForm({ project, materials = [], embedded = false, onCancel, onSaved }: PageProps & { embedded?: boolean; onCancel?: () => void; onSaved?: () => void }) {

    const baseUrl =
        `/planner/projects/${project.id}/requisitions`;

    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');

    const form = useForm<RequisitionForm>({
        required_date: '',
        remarks: '',
        items: [],
    });

    const selectedIds = new Set(
        form.data.items.map(item => item.project_bom_item_id)
    );

    const filteredMaterials = materials.filter(material => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            material.material_code,
            material.description,
            material.unit,
        ].some(value =>
            String(value ?? '').toLowerCase().includes(query)
        );

        const matchesFilter =
            filter === 'all'
            || (filter === 'selected'
                && selectedIds.has(material.id))
            || (filter === 'verified'
                && material.is_verified)
            || (filter === 'review'
                && !material.is_verified
                && !material.is_manual_pr)
            || (filter === 'manual_pr'
                && material.is_manual_pr)
            || (filter === 'remaining'
                && material.can_request);

        return matchesSearch && matchesFilter;
    });

    const selectable = filteredMaterials.filter(
        material => material.can_request
    );

    const allSelected =
        selectable.length > 0
        && selectable.every(material =>
            selectedIds.has(material.id)
        );

    const selectedMaterials = materials.filter(
        material => selectedIds.has(material.id)
    );

    const reviewCount = selectedMaterials.filter(
        material => !material.is_verified
            && !material.is_manual_pr
    ).length;

    const manualCount = selectedMaterials.filter(
        material => material.is_manual_pr
    ).length;

    const invalidCount = form.data.items.filter(item => {
        const material = materials.find(
            material => material.id === item.project_bom_item_id
        );

        return !material
            || !validQuantity(
                item.requested_quantity,
                material.remaining_quantity
            );
    }).length;

    function toggleMaterial(material: Material) {
        if (!material.can_request || form.processing) return;

        if (selectedIds.has(material.id)) {
            form.setData(
                'items',
                form.data.items.filter(
                    item => item.project_bom_item_id !== material.id
                )
            );

            return;
        }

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

    function toggleAll() {
        if (form.processing) return;

        const visibleIds = new Set(
            selectable.map(material => material.id)
        );

        if (allSelected) {
            form.setData(
                'items',
                form.data.items.filter(
                    item => !visibleIds.has(
                        item.project_bom_item_id
                    )
                )
            );

            return;
        }

        const additions = selectable
            .filter(material => !selectedIds.has(material.id))
            .map(material => ({
                project_bom_item_id: material.id,
                requested_quantity: formatQuantity(
                    material.remaining_quantity
                ),
                remarks: '',
            }));

        form.setData('items', [
            ...form.data.items,
            ...additions,
        ]);
    }

    function updateQuantity(id: number, value: string) {
        form.setData(
            'items',
            form.data.items.map(item =>
                item.project_bom_item_id === id
                    ? { ...item, requested_quantity: value }
                    : item
            )
        );
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (
            form.processing
            || !form.data.items.length
            || invalidCount > 0
        ) {
            return;
        }

        form.post(baseUrl, {
            preserveScroll: true,
            onSuccess: () => { if (embedded) { form.reset(); onSaved?.(); } },
        });
    }

    return (
        <>
            {!embedded && <Head title="Create Material Requisition" />}

            <div className="min-w-0 space-y-5">

                {!embedded && <Button variant="ghost" size="sm" asChild>
                    <Link href={baseUrl}>
                        <ArrowLeft size={16}/>
                        Back to Requisitions
                    </Link>
                </Button>}

                {/* PAGE HEADER */}

                <PageHeader eyebrow="Field Operations" title="Create Material Requisition" description="Select required materials from the active BOM."  />
<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard title="BOM Materials" value={materials.length} icon={FileSpreadsheet} /><StatCard title="Selected Materials" value={form.data.items.length} icon={ClipboardList} /><StatCard title="Requires Review" value={reviewCount} icon={AlertCircle} /><StatCard title="Manual PR" value={manualCount} icon={ClipboardList} /></section>


                <form onSubmit={submit} className="space-y-5">

                    {/* PROJECT CONTEXT */}

                    <Card className="block gap-0 shadow-none rounded-lg border bg-card p-4">

                        <p className="font-mono text-xs text-muted-foreground">
                            {project.project_code}
                        </p>

                        <h2 className="mt-1 text-sm font-semibold">
                            {project.project_name}
                        </h2>

                        <div className="mt-4 grid gap-4 sm:grid-cols-2">

                            <div className="space-y-2">
                                <label className="text-xs font-medium">
                                    Requisition Code
                                </label>

                                <Input
                                    value="Auto-generated upon saving"
                                    disabled
                                />
                            </div>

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

                                {form.errors.required_date && (
                                    <p className="text-xs text-red-600">
                                        {form.errors.required_date}
                                    </p>
                                )}
                            </div>

                        </div>
                    </Card>

                    {/* MATERIAL SELECTION */}

                    <Card className="block gap-0 py-0 shadow-none min-w-0 overflow-hidden rounded-lg border bg-card">

                        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                            <div>
                                <h2 className="flex items-center gap-2 text-sm font-semibold">
                                    <FileSpreadsheet size={17}/>
                                    BOM Materials
                                </h2>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Select materials and specify requested quantities.
                                </p>
                            </div>

                            <span className="rounded-md bg-muted px-2.5 py-1 text-xs">
                                {materials.length} materials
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
                                    placeholder="Search material code or description..."
                                    aria-label="Search materials"
                                    className="pl-9"
                                    value={search}
                                    onChange={event =>
                                        setSearch(event.target.value)
                                    }
                                />
                            </div>

                            <select
                                aria-label="Filter materials"
                                value={filter}
                                onChange={event =>
                                    setFilter(event.target.value)
                                }
                                className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                            >
                                <option value="all">All Materials</option>
                                <option value="selected">Selected Materials</option>
                                <option value="verified">Verified</option>
                                <option value="review">Requires Review</option>
                                <option value="manual_pr">Manual PR</option>
                                <option value="remaining">Remaining Quantity</option>
                            </select>

                            {(search || filter !== 'all') && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                        setSearch('');
                                        setFilter('all');
                                    }}
                                >
                                    <X size={14}/>
                                    Clear
                                </Button>
                            )}

                        </div>

                        {/* SELECTION SUMMARY */}

                        <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3">

                            <div className="flex flex-wrap gap-4 text-xs">

                                <span className="font-medium">
                                    {form.data.items.length} selected
                                </span>

                                {reviewCount > 0 && (
                                    <span className="text-amber-600">
                                        {reviewCount} requires review
                                    </span>
                                )}

                                {manualCount > 0 && (
                                    <span className="text-muted-foreground">
                                        {manualCount} Manual PR
                                    </span>
                                )}

                            </div>

                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={
                                    form.processing
                                    || !form.data.items.length
                                }
                                onClick={() => form.setData('items', [])}
                            >
                                Clear Selection
                            </Button>

                        </div>

                        {/* MATERIAL TABLE */}

                        <div className="max-h-[60vh] overflow-auto">

                            <table className="w-full text-left text-xs">

                                <thead className="sticky top-0 z-10 border-b bg-muted">

                                    <tr>

                                        <th className="px-4 py-3">
                                            <input
                                                type="checkbox"
                                                aria-label="Select all filtered materials"
                                                checked={allSelected}
                                                disabled={
                                                    form.processing
                                                    || !selectable.length
                                                }
                                                onChange={toggleAll}
                                                className="size-4 accent-primary"
                                            />
                                        </th>

                                        {[
                                            'Material',
                                            'BOM Qty',
                                            'Requested',
                                            'Remaining',
                                            'Request Qty',
                                            'Unit',
                                            'Validation',
                                        ].map(heading => (
                                            <th
                                                key={heading}
                                                className="whitespace-nowrap px-3 py-3 font-medium text-muted-foreground"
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

                                        const item = form.data.items.find(
                                            item =>
                                                item.project_bom_item_id
                                                === material.id
                                        );

                                        const invalid = item
                                            ? !validQuantity(
                                                item.requested_quantity,
                                                material.remaining_quantity
                                            )
                                            : false;

                                        return (
                                            <tr
                                                key={material.id}
                                                className={
                                                    selected
                                                        ? 'bg-muted/30'
                                                        : 'hover:bg-muted/20'
                                                }
                                            >

                                                <td className="px-4 py-3">
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Select ${material.description}`}
                                                        checked={selected}
                                                        disabled={
                                                            !material.can_request
                                                            || form.processing
                                                        }
                                                        onChange={() =>
                                                            toggleMaterial(material)
                                                        }
                                                        className="size-4 accent-primary"
                                                    />
                                                </td>

                                                <td className="min-w-[240px] px-3 py-3">

                                                    <p className="font-mono text-[11px] text-muted-foreground">
                                                        {material.material_code || 'Missing Code'}
                                                    </p>

                                                    <p className="mt-1 font-medium">
                                                        {material.description}
                                                    </p>

                                                    {material.document && (
                                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                                            BOM Rev. {material.document.revision}
                                                        </p>
                                                    )}

                                                </td>

                                                <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                                                    {formatQuantity(material.quantity)}
                                                </td>

                                                <td className="whitespace-nowrap px-3 py-3 tabular-nums text-muted-foreground">
                                                    {formatQuantity(material.requested_quantity)}
                                                </td>

                                                <td className="whitespace-nowrap px-3 py-3 font-medium tabular-nums">
                                                    {formatQuantity(material.remaining_quantity)}
                                                </td>

                                                <td className="min-w-[110px] px-3 py-3">

                                                    <Input
                                                        type="number"
                                                        min="0.0001"
                                                        step="0.0001"
                                                        max={material.remaining_quantity}
                                                        aria-label={`Requested quantity for ${material.description}`}
                                                        value={item?.requested_quantity ?? ''}
                                                        disabled={
                                                            !selected
                                                            || form.processing
                                                        }
                                                        onChange={event =>
                                                            updateQuantity(
                                                                material.id,
                                                                event.target.value
                                                            )
                                                        }
                                                        className={`h-8 w-24 text-xs ${
                                                            invalid
                                                                ? 'border-red-500'
                                                                : ''
                                                        }`}
                                                    />

                                                    {invalid && (
                                                        <p className="mt-1 text-[10px] text-red-600">
                                                            Invalid quantity
                                                        </p>
                                                    )}

                                                </td>

                                                <td className="px-3 py-3">
                                                    {material.unit}
                                                </td>

                                                <td className="min-w-[145px] px-3 py-3">
                                                    <ValidationBadge
                                                        status={material.validation_status}
                                                    />

                                                    {!material.can_request && (
                                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                                            Fully requested
                                                        </p>
                                                    )}
                                                </td>

                                            </tr>
                                        );
                                    })}

                                    {!filteredMaterials.length && (
                                        <tr>
                                            <td
                                                colSpan={8}
                                                className="p-12 text-center text-muted-foreground"
                                            >
                                                <ClipboardList
                                                    size={28}
                                                    className="mx-auto mb-3"
                                                />
                                                No matching materials.
                                            </td>
                                        </tr>
                                    )}

                                </tbody>

                            </table>

                        </div>

                        <div className="border-t px-4 py-3 text-xs text-muted-foreground">
                            Showing {filteredMaterials.length} of {materials.length} materials
                        </div>

                    </Card>

                    {/* VALIDATION NOTICE */}

                    {(reviewCount > 0 || manualCount > 0) && (
                        <section className="flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">

                            <AlertCircle
                                size={18}
                                className="mt-0.5 shrink-0 text-amber-600"
                            />

                            <div>
                                <p className="text-sm font-medium">
                                    Selected Materials Require Review
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Unverified materials and Manual PR
                                    items may be saved in this draft.
                                    Material eligibility must be resolved
                                    before standard warehouse submission.
                                </p>
                            </div>

                        </section>
                    )}

                    {/* REMARKS */}

                    <Card className="block gap-0 shadow-none space-y-3 rounded-lg border bg-card p-4">

                        <label
                            htmlFor="remarks"
                            className="text-sm font-medium"
                        >
                            Remarks (Optional)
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
                            placeholder="Enter additional material requirements or instructions..."
                            className="w-full rounded-md border border-input bg-background p-3 text-sm"
                        />

                    </Card>

                    {/* SERVER VALIDATION ERRORS */}

                    {Object.keys(form.errors).length > 0 && (
                        <div
                            role="alert"
                            className="space-y-1 rounded-md border border-red-500/20 p-3"
                        >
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
                        </div>
                    )}

                    {/* FOOTER ACTIONS */}

                    <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">

                        <p className="text-xs text-muted-foreground">
                            {form.data.items.length} materials selected
                            {invalidCount > 0
                                ? ` · ${invalidCount} invalid quantities`
                                : ''}
                        </p>

                        <div className="flex gap-2">

                            <Button
                                variant="outline"
                                type="button"
                                disabled={form.processing}
                                asChild={!embedded && !form.processing}
                                onClick={embedded ? onCancel : undefined}
                            >
                                {form.processing || embedded
                                    ? <span>Cancel</span>
                                    : <Link href={baseUrl}>Cancel</Link>}
                            </Button>

                            <Button
                                type="submit"
                                loading={form.processing}
                                disabled={
                                    form.processing
                                    || !form.data.items.length
                                    || invalidCount > 0
                                }
                            >
                                <Save size={16}/>

                                {form.processing
                                    ? 'Saving...'
                                    : 'Save Draft'}
                            </Button>

                        </div>

                    </footer>

                </form>

            </div>
        </>
    );
}

function ValidationBadge({ status }: { status: string }) {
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
        <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${styles}`}
        >
            {verified
                ? <CheckCircle2 size={12}/>
                : !manual
                    ? <AlertCircle size={12}/>
                    : null}

            {validationLabels[status] ?? 'Not Checked'}
        </span>
    );
}
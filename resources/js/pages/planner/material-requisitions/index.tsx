import { Card } from '@/components/ui/card';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    ArrowLeft,
    Plus,
    Search,
    ClipboardList,
    ChevronRight,
    X,
    Lock,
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

type Requisition = {
    id: number;
    requisition_code: string;
    required_date: string | null;
    status: string;
    remarks: string | null;
    items_count: number;
    created_at: string;
    submitted_at: string | null;
    requester: {
        id: number;
        name: string;
    } | null;
    reviewer: {
        id: number;
        name: string;
    } | null;
};

type PageProps = {
    project: Project;
    requisitions: Requisition[];
    can_create: boolean;
};

const statuses: Record<string, string> = {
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
    draft:
        'border-zinc-500/20 bg-zinc-500/10 text-muted-foreground',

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
        'border-zinc-500/20 bg-zinc-500/10 text-muted-foreground',
};

function formatDate(value?: string | null) {
    if (!value) return '—';

    const date = new Date(value.slice(0, 10) + 'T00:00:00');

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function formatLabel(value: string) {
    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

export default function MaterialRequisitionsIndex() {
    const {
        project,
        requisitions = [],
        can_create,
    } = usePage<PageProps>().props;

    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('all');

    const baseUrl =
        `/planner/projects/${project.id}/requisitions`;

    const filtered = requisitions.filter(requisition => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            requisition.requisition_code,
            requisition.requester?.name,
            requisition.remarks,
        ].some(value =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        const matchesStatus =
            status === 'all' ||
            requisition.status === status;

        return matchesSearch && matchesStatus;
    });

    const hasFilters =
        search !== '' || status !== 'all';

    function clearFilters() {
        setSearch('');
        setStatus('all');
    }

    return (
        <>
            <Head title="Material Requisitions" />

            <PageContainer>

                {/* BACK NAVIGATION */}

                <Button variant="ghost" size="sm" asChild>
                    <Link
                        href={`/planner/projects?project=${project.id}`}
                    >
                        <ArrowLeft size={16} />
                        Back to Project
                    </Link>
                </Button>

                {/* PAGE HEADER */}

                <PageHeader eyebrow="Field Operations" title="Material Requisitions" description="Prepare and track material requests for warehouse processing." actions={<> {can_create ? (
                        <Button asChild>
                            <Link href={`${baseUrl}/create`}>
                                <Plus size={16} />
                                New Requisition
                            </Link>
                        </Button>
                    ) : (
                        <Button disabled>
                            <Lock size={15} />
                            New Requisition
                        </Button>
                    )} </>} />
<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard title="Total Requisitions" value={requisitions.length} icon={ClipboardList} /><StatCard title="Drafts" value={requisitions.filter(r=>r.status==='draft').length} icon={ClipboardList} /><StatCard title="Submitted" value={requisitions.filter(r=>r.status==='submitted').length} icon={ClipboardList} /><StatCard title="Allocated" value={requisitions.filter(r=>r.status==='allocated').length} icon={ClipboardList} /></section>


                {/* PROJECT CONTEXT */}

                <Card className="block gap-0 shadow-none rounded-lg border bg-card p-4">

                    <div className="flex flex-wrap items-start justify-between gap-3">

                        <div>
                            <p className="font-mono text-xs text-muted-foreground">
                                {project.project_code}
                            </p>

                            <h2 className="mt-1 text-sm font-semibold">
                                {project.project_name}
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                {formatLabel(project.current_stage)}
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {formatLabel(project.status)}
                        </span>

                    </div>

                </Card>

                {/* ELIGIBILITY NOTICE */}

                {!can_create && (
                    <section className="flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">

                        <Lock
                            size={18}
                            className="mt-0.5 shrink-0 text-amber-600"
                        />

                        <div>
                            <h2 className="text-sm font-medium">
                                Requisition Creation Unavailable
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                The project must be at the Material
                                Requisition stage, have an active
                                BOM containing materials, and must
                                not be on hold or completed.
                            </p>
                        </div>

                    </section>
                )}

                {/* REQUISITION DIRECTORY */}

                <Card className="block gap-0 py-0 shadow-none min-w-0 overflow-hidden rounded-lg border bg-card">

                    {/* TABLE HEADER */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">

                                <ClipboardList
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Requisition History
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                View submitted requests and
                                manage requisition drafts.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {requisitions.length}{' '}
                            {requisitions.length === 1
                                ? 'requisition'
                                : 'requisitions'}
                        </span>

                    </div>

                    {/* SEARCH AND FILTERS */}

                    <div className="flex flex-wrap items-center gap-2 border-b p-4">

                        <div className="relative min-w-[220px] flex-1">

                            <Search
                                size={16}
                                className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                            />

                            <Input
                                aria-label="Search requisitions"
                                placeholder="Search requisitions..."
                                className="pl-9"
                                value={search}
                                onChange={event =>
                                    setSearch(event.target.value)
                                }
                            />

                        </div>

                        <select
                            aria-label="Requisition status"
                            value={status}
                            onChange={event =>
                                setStatus(event.target.value)
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">
                                All Statuses
                            </option>

                            {Object.entries(statuses).map(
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
                                <X size={14} />
                                Clear
                            </Button>
                        )}

                    </div>

                    {/* REQUISITION TABLE */}

                    <div className="overflow-x-auto">

                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">

                                <tr>
                                    {[
                                        'Requisition',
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

                                {filtered.length === 0 ? (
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
                                                {requisitions.length
                                                    ? 'No matching requisitions'
                                                    : 'No material requisitions yet'}
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {requisitions.length
                                                    ? 'Try adjusting your search or filters.'
                                                    : 'Create a requisition using the confirmed BOM.'}
                                            </p>

                                            {hasFilters ? (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="mt-4"
                                                    onClick={clearFilters}
                                                >
                                                    Clear Filters
                                                </Button>
                                            ) : can_create ? (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="mt-4"
                                                    asChild
                                                >
                                                    <Link href={`${baseUrl}/create`}>
                                                        <Plus size={15} />
                                                        New Requisition
                                                    </Link>
                                                </Button>
                                            ) : null}

                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map(requisition => (
                                        <tr
                                            key={requisition.id}
                                            className="transition-colors hover:bg-muted/50"
                                        >

                                            {/* REQUISITION CODE */}

                                            <td className="min-w-[160px] px-4 py-4">

                                                <Link
                                                    href={`${baseUrl}/${requisition.id}`}
                                                    className="text-sm font-medium hover:underline"
                                                >
                                                    {requisition.requisition_code}
                                                </Link>

                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    Created {formatDate(requisition.created_at)}
                                                </p>

                                            </td>

                                            {/* REQUESTER */}

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {requisition.requester?.name ?? '—'}
                                            </td>

                                            {/* MATERIAL COUNT */}

                                            <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">
                                                {requisition.items_count}{' '}
                                                {requisition.items_count === 1
                                                    ? 'item'
                                                    : 'items'}
                                            </td>

                                            {/* REQUIRED DATE */}

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {formatDate(requisition.required_date)}
                                            </td>

                                            {/* SUBMISSION DATE */}

                                            <td className="whitespace-nowrap px-4 py-4 text-xs">
                                                {formatDate(requisition.submitted_at)}
                                            </td>

                                            {/* STATUS */}

                                            <td className="whitespace-nowrap px-4 py-4">

                                                <span
                                                    className={`inline-flex rounded-md border px-2 py-1 text-[11px] font-medium ${
                                                        statusStyles[requisition.status] ??
                                                        'border-border bg-muted text-muted-foreground'
                                                    }`}
                                                >
                                                    {statuses[requisition.status] ??
                                                        formatLabel(requisition.status)}
                                                </span>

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
                                                        aria-label={`Open ${requisition.requisition_code}`}
                                                        title="Open Requisition"
                                                    >
                                                        <ChevronRight size={17} />
                                                    </Link>
                                                </Button>

                                            </td>

                                        </tr>
                                    ))
                                )}

                            </tbody>

                        </table>

                    </div>

                    {/* TABLE FOOTER */}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">

                        <span>
                            Showing {filtered.length} of{' '}
                            {requisitions.length} requisitions
                        </span>

                        <span>
                            Project Material Requests
                        </span>

                    </div>

                </Card>

            </PageContainer>
        </>
    );
}
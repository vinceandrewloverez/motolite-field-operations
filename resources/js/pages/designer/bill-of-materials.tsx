import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    Search,
    FileSpreadsheet,
    FolderOpen,
    CheckCircle2,
    Clock,
    AlertCircle,
    Download,
    ExternalLink,
    History,
    ChevronRight,
    X,
    Archive,
    Layers,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type BomItem = {
    id: number;
    material_code: string | null;
    description: string;
    quantity: string | number;
    unit: string;
    source_row: number;
    is_manual_pr: boolean;
    is_verified: boolean;
};

type BomDocument = {
    id: number;
    title: string;
    original_name: string;
    file_size: number;
    revision: number;
    remarks: string | null;
    is_active: boolean;
    document_status: string;
    replaces_document_id: number | null;
    uploaded_by: string | null;
    created_at: string;
    superseded_at: string | null;
    archived_at: string | null;
    material_count: number;
    items: BomItem[];
    download_url: string;
    preview_url: string;
};

type Readiness =
    | 'awaiting_bom'
    | 'needs_review'
    | 'ready';

type Project = {
    id: number;
    project_code: string;
    project_name: string;
    client_name: string;
    classification: string;
    status: string;
    current_stage: string;
    readiness: Readiness;
    is_ready: boolean;
    active_bom_count: number;
    total_materials: number;
    missing_codes: number;
    manual_pr_count: number;
    unverified_count: number;
    documents: BomDocument[];
    project_url: string;
};

type PageProps = {
    projects: Project[];
};

type WorkspaceTab = 'materials' | 'history';

// ==========================================
// HELPERS
// ==========================================

function formatDate(value?: string | null) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function formatQuantity(value: string | number) {
    return String(value)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '');
}

function formatSize(bytes: number) {
    return bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${(bytes / 1024).toFixed(1)} KB`;
}

// ==========================================
// BOM WORKSPACE
// ==========================================

export default function BillOfMaterials() {
    const { projects = [] } =
        usePage<PageProps>().props;

    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');

    const [selectedId, setSelectedId] =
        useState<number | null>(
            projects[0]?.id ?? null
        );

    const filteredProjects = projects.filter((project) => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            project.project_code,
            project.project_name,
            project.client_name,
        ].some((value) =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        const matchesFilter =
            filter === 'all' ||
            project.readiness === filter;

        return matchesSearch && matchesFilter;
    });

    const selectedProject =
        filteredProjects.find(
            (project) => project.id === selectedId
        ) ??
        filteredProjects[0] ??
        null;

    return (
        <>
            <Head title="Bill of Materials" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Survey & Design
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Bill of Materials
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Review project material requirements
                            and BOM readiness.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                        <FileSpreadsheet size={16} />
                        BOM Workspace
                    </div>
                </header>

                {/* SPLIT-PANE WORKSPACE */}

                <section className="grid min-h-[650px] min-w-0 overflow-hidden rounded-xl border bg-card lg:grid-cols-[300px_minmax(0,1fr)]">

                    {/* LEFT PANEL - PROJECTS */}

                    <aside className="flex min-w-0 flex-col border-b lg:border-r lg:border-b-0">

                        <div className="space-y-3 border-b p-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-semibold">
                                    Project BOMs
                                </h2>

                                <span className="text-xs text-muted-foreground">
                                    {projects.length} projects
                                </span>
                            </div>

                            <div className="relative">
                                <Search
                                    size={15}
                                    className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                                />

                                <Input
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder="Find project..."
                                    aria-label="Find project"
                                    className="pl-9"
                                />
                            </div>

                            <select
                                value={filter}
                                onChange={(event) =>
                                    setFilter(event.target.value)
                                }
                                aria-label="BOM readiness filter"
                                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                            >
                                <option value="all">
                                    All Projects
                                </option>

                                <option value="ready">
                                    Ready for Requisition
                                </option>

                                <option value="awaiting_bom">
                                    Awaiting BOM
                                </option>

                                <option value="needs_review">
                                    Needs Review
                                </option>
                            </select>
                        </div>

                        {/* PROJECT LIST */}

                        <div className="max-h-[650px] flex-1 space-y-1 overflow-y-auto p-2">

                            {filteredProjects.length === 0 ? (
                                <div className="px-4 py-12 text-center">
                                    <FolderOpen
                                        size={30}
                                        className="mx-auto mb-3 text-muted-foreground"
                                    />

                                    <p className="text-sm font-medium">
                                        No projects found
                                    </p>

                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="mt-3"
                                        onClick={() => {
                                            setSearch('');
                                            setFilter('all');
                                        }}
                                    >
                                        Clear Filters
                                    </Button>
                                </div>
                            ) : (
                                filteredProjects.map((project) => {
                                    const selected =
                                        selectedProject?.id === project.id;

                                    return (
                                        <button
                                            key={project.id}
                                            type="button"
                                            aria-pressed={selected}
                                            onClick={() =>
                                                setSelectedId(project.id)
                                            }
                                            className={`w-full rounded-md border p-3 text-left transition-colors ${
                                                selected
                                                    ? 'border-red-700/20 bg-red-500/5'
                                                    : 'border-transparent hover:bg-muted/60'
                                            }`}
                                        >
                                            <div className="flex items-start gap-2">
                                                <div className="min-w-0 flex-1">

                                                    <p className="font-mono text-[10px] text-muted-foreground">
                                                        {project.project_code}
                                                    </p>

                                                    <p className="mt-1 break-words text-sm font-medium">
                                                        {project.project_name}
                                                    </p>

                                                    <div className="mt-2">
                                                        <ReadinessStatus
                                                            readiness={
                                                                project.readiness
                                                            }
                                                        />
                                                    </div>

                                                    {project.active_bom_count > 0 && (
                                                        <p className="mt-2 text-[11px] text-muted-foreground">
                                                            {project.active_bom_count} BOM
                                                            {project.active_bom_count !== 1 ? 's' : ''}
                                                            {' · '}
                                                            {project.total_materials} materials
                                                        </p>
                                                    )}
                                                </div>

                                                {selected && (
                                                    <ChevronRight
                                                        size={15}
                                                        className="mt-1 shrink-0 text-red-700 dark:text-red-400"
                                                    />
                                                )}
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        <div className="border-t px-4 py-3 text-[11px] text-muted-foreground">
                            Showing {filteredProjects.length} of{' '}
                            {projects.length} projects
                        </div>
                    </aside>

                    {/* RIGHT PANEL - BOM DETAILS */}

                    {selectedProject ? (
                        <BomWorkspace
                            key={selectedProject.id}
                            project={selectedProject}
                        />
                    ) : (
                        <div className="flex min-h-[500px] flex-col items-center justify-center p-8 text-center">
                            <FileSpreadsheet
                                size={48}
                                strokeWidth={1.4}
                                className="mb-4 text-muted-foreground/50"
                            />

                            <h2 className="font-semibold">
                                No project selected
                            </h2>

                            <p className="mt-2 text-sm text-muted-foreground">
                                Select a project to review its BOM.
                            </p>
                        </div>
                    )}
                </section>

                <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                        Motolite Energy Solutions · Designer Workspace
                    </span>

                    <span>
                        Material requirements, not warehouse inventory
                    </span>
                </footer>
            </main>
        </>
    );
}

// ==========================================
// SELECTED PROJECT WORKSPACE
// ==========================================

function BomWorkspace({
    project,
}: {
    project: Project;
}) {
    const activeDocuments = project.documents.filter(
        (document) => document.is_active
    );

    const [tab, setTab] =
        useState<WorkspaceTab>('materials');

    const [documentId, setDocumentId] =
        useState<number | null>(
            activeDocuments[0]?.id ?? null
        );

    const [historicalId, setHistoricalId] =
        useState<number | null>(null);

    const [materialSearch, setMaterialSearch] =
        useState('');

    const [materialFilter, setMaterialFilter] =
        useState('all');

    const selectedDocument =
        activeDocuments.find(
            (document) => document.id === documentId
        ) ??
        activeDocuments[0] ??
        null;

    const historicalDocument =
        project.documents.find(
            (document) => document.id === historicalId
        ) ?? null;

    const materials = selectedDocument?.items ?? [];

    const filteredMaterials = materials.filter((item) => {
        const query = materialSearch.trim().toLowerCase();

        const matchesSearch = [
            item.material_code,
            item.description,
            item.unit,
        ].some((value) =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        const matchesFilter =
            materialFilter === 'all' ||
            (materialFilter === 'missing' &&
                !item.material_code?.trim()) ||
            (materialFilter === 'manual' &&
                item.is_manual_pr) ||
            (materialFilter === 'unverified' &&
                !item.is_verified);

        return matchesSearch && matchesFilter;
    });

    return (
        <div className="min-w-0">

            {/* PROJECT HEADER */}

            <header className="border-b p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">

                    <div className="min-w-0">
                        <p className="font-mono text-xs text-muted-foreground">
                            {project.project_code}
                        </p>

                        <h2 className="mt-1 break-words text-xl font-semibold tracking-tight">
                            {project.project_name}
                        </h2>

                        <p className="mt-1 text-xs text-muted-foreground">
                            {project.client_name}
                            {' · '}
                            {project.classification}
                        </p>

                        <div className="mt-3">
                            <ReadinessStatus
                                readiness={project.readiness}
                            />
                        </div>
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        asChild
                    >
                        <Link href={project.project_url}>
                            <ExternalLink size={14} />
                            Open Project
                        </Link>
                    </Button>
                </div>
            </header>

            {/* WORKSPACE TABS */}

            <div className="flex gap-5 border-b px-5">
                {[
                    {
                        value: 'materials' as const,
                        label: 'Materials',
                        icon: Layers,
                    },
                    {
                        value: 'history' as const,
                        label: 'Revision History',
                        icon: History,
                    },
                ].map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        aria-pressed={tab === item.value}
                        onClick={() => {
                            setTab(item.value);
                            setHistoricalId(null);
                        }}
                        className={`flex items-center gap-2 border-b-2 py-3 text-sm font-medium transition-colors ${
                            tab === item.value
                                ? 'border-red-700 text-red-700 dark:border-red-400 dark:text-red-400'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <item.icon size={15} />
                        {item.label}
                    </button>
                ))}
            </div>

            {/* MATERIALS TAB */}

            {tab === 'materials' && (
                <div className="space-y-5 p-5">

                    {!selectedDocument ? (
                        <div className="flex flex-col items-center rounded-lg border border-dashed px-6 py-16 text-center">
                            <FileSpreadsheet
                                size={42}
                                strokeWidth={1.4}
                                className="mb-4 text-muted-foreground/50"
                            />

                            <h3 className="font-semibold">
                                No active BOM available
                            </h3>

                            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                                This project is awaiting material
                                documentation. Upload and review
                                its BOM from Project Details.
                            </p>

                            <Button className="mt-5" asChild>
                                <Link href={project.project_url}>
                                    <FolderOpen size={16} />
                                    Open Project
                                </Link>
                            </Button>
                        </div>
                    ) : (
                        <>

                            {/* MULTIPLE ACTIVE BOM SELECTION */}

                            {activeDocuments.length > 1 && (
                                <div className="space-y-2">
                                    <label
                                        htmlFor="active-bom"
                                        className="text-xs font-medium"
                                    >
                                        Active BOM Document
                                    </label>

                                    <select
                                        id="active-bom"
                                        value={selectedDocument.id}
                                        onChange={(event) => {
                                            setDocumentId(
                                                Number(event.target.value)
                                            );
                                            setMaterialSearch('');
                                            setMaterialFilter('all');
                                        }}
                                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                    >
                                        {activeDocuments.map((document) => (
                                            <option
                                                key={document.id}
                                                value={document.id}
                                            >
                                                {document.title || document.original_name}
                                                {' — Revision '}
                                                {document.revision}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* ACTIVE BOM FILE */}

                            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/20 p-4">
                                <div className="rounded-lg border bg-card p-3">
                                    <FileSpreadsheet
                                        size={28}
                                        className="text-emerald-600"
                                    />
                                </div>

                                <div className="min-w-0 flex-1">
                                    <p className="break-all text-sm font-semibold">
                                        {selectedDocument.title ||
                                            selectedDocument.original_name}
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Revision {selectedDocument.revision}
                                        {' · '}
                                        {formatSize(selectedDocument.file_size)}
                                        {' · '}
                                        {formatDate(selectedDocument.created_at)}
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Uploaded by:{' '}
                                        {selectedDocument.uploaded_by ?? '—'}
                                    </p>
                                </div>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    asChild
                                >
                                    <a href={selectedDocument.download_url}>
                                        <Download size={15} />
                                        Download
                                    </a>
                                </Button>
                            </div>

                            {/* MATERIAL SUMMARY */}

                            <div className="grid grid-cols-3 gap-3">
                                <Summary
                                    label="Total Materials"
                                    value={materials.length}
                                />

                                <Summary
                                    label="Missing E-CODE"
                                    value={
                                        materials.filter(
                                            (item) =>
                                                !item.material_code?.trim()
                                        ).length
                                    }
                                    warning
                                />

                                <Summary
                                    label="Manual PR"
                                    value={
                                        materials.filter(
                                            (item) => item.is_manual_pr
                                        ).length
                                    }
                                />
                            </div>

                            {/* MATERIAL SEARCH */}

                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative min-w-[180px] flex-1">
                                    <Search
                                        size={15}
                                        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                                    />

                                    <Input
                                        placeholder="Search E-CODE or description..."
                                        aria-label="Search BOM materials"
                                        value={materialSearch}
                                        onChange={(event) =>
                                            setMaterialSearch(
                                                event.target.value
                                            )
                                        }
                                        className="pl-9"
                                    />
                                </div>

                                <select
                                    aria-label="Filter materials"
                                    value={materialFilter}
                                    onChange={(event) =>
                                        setMaterialFilter(event.target.value)
                                    }
                                    className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                                >
                                    <option value="all">
                                        All Materials
                                    </option>

                                    <option value="missing">
                                        Missing E-CODE
                                    </option>

                                    <option value="manual">
                                        Manual PR
                                    </option>

                                    <option value="unverified">
                                        Unverified
                                    </option>
                                </select>

                                {(materialSearch ||
                                    materialFilter !== 'all') && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setMaterialSearch('');
                                            setMaterialFilter('all');
                                        }}
                                    >
                                        <X size={14} />
                                        Clear
                                    </Button>
                                )}
                            </div>

                            {/* MATERIALS TABLE */}

                            <MaterialsTable
                                items={filteredMaterials}
                            />

                            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                                <span>
                                    Showing {filteredMaterials.length} of{' '}
                                    {materials.length} materials
                                </span>

                                <span>
                                    Read-only material records
                                </span>
                            </div>

                            {materials.some(
                                (item) => !item.is_verified
                            ) && (
                                <div className="flex items-start gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-400">
                                    <AlertCircle
                                        size={15}
                                        className="mt-0.5 shrink-0"
                                    />

                                    <p>
                                        Official E-CODE verification
                                        is pending. Quantities represent
                                        design requirements, not available
                                        warehouse stock.
                                    </p>
                                </div>
                            )}

                            {selectedDocument.remarks && (
                                <div className="rounded-md border p-3">
                                    <p className="text-xs font-medium">
                                        Remarks
                                    </p>

                                    <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                                        {selectedDocument.remarks}
                                    </p>
                                </div>
                            )}

                            <div className="flex justify-end border-t pt-4">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    asChild
                                >
                                    <Link href={project.project_url}>
                                        <ExternalLink size={15} />
                                        Manage BOM in Project
                                    </Link>
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* REVISION HISTORY TAB */}

            {tab === 'history' && (
                <div className="space-y-4 p-5">
                    <div>
                        <h3 className="text-sm font-semibold">
                            BOM Revision History
                        </h3>

                        <p className="mt-1 text-xs text-muted-foreground">
                            Review active, superseded and archived
                            BOM records.
                        </p>
                    </div>

                    {project.documents.length === 0 ? (
                        <div className="rounded-lg border border-dashed p-12 text-center">
                            <History
                                size={32}
                                className="mx-auto mb-3 text-muted-foreground"
                            />

                            <p className="text-sm text-muted-foreground">
                                No BOM revision history available.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {[...project.documents]
                                .sort((a, b) => b.id - a.id)
                                .map((document) => (
                                    <div
                                        key={document.id}
                                        className="rounded-lg border p-4"
                                    >
                                        <div className="flex flex-wrap items-start gap-3">

                                            <div className="rounded-md bg-muted p-2.5">
                                                {document.document_status ===
                                                'archived' ? (
                                                    <Archive
                                                        size={20}
                                                        className="text-muted-foreground"
                                                    />
                                                ) : (
                                                    <FileSpreadsheet
                                                        size={20}
                                                        className="text-emerald-600"
                                                    />
                                                )}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="break-all text-sm font-medium">
                                                    {document.title ||
                                                        document.original_name}
                                                </p>

                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    Revision {document.revision}
                                                    {' · '}
                                                    {document.material_count} materials
                                                </p>

                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    {formatDate(document.created_at)}
                                                    {' · '}
                                                    {document.uploaded_by ?? '—'}
                                                </p>
                                            </div>

                                            <RevisionStatus
                                                status={
                                                    document.document_status
                                                }
                                            />
                                        </div>

                                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    setHistoricalId(
                                                        historicalId === document.id
                                                            ? null
                                                            : document.id
                                                    )
                                                }
                                            >
                                                <Layers size={14} />
                                                {historicalId === document.id
                                                    ? 'Hide Materials'
                                                    : 'View Materials'}
                                            </Button>

                                            <Button
                                                variant="outline"
                                                size="sm"
                                                asChild
                                            >
                                                <a href={document.download_url}>
                                                    <Download size={14} />
                                                    Download
                                                </a>
                                            </Button>
                                        </div>

                                        {historicalDocument?.id ===
                                            document.id && (
                                            <div className="mt-4 space-y-3 border-t pt-4">
                                                <p className="text-xs font-medium">
                                                    Revision {document.revision}
                                                    {' — Saved Materials'}
                                                </p>

                                                <MaterialsTable
                                                    items={
                                                        historicalDocument.items
                                                    }
                                                />

                                                <p className="text-xs text-muted-foreground">
                                                    {historicalDocument.items.length}
                                                    {' material records'}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ==========================================
// MATERIALS TABLE
// ==========================================

function MaterialsTable({
    items,
}: {
    items: BomItem[];
}) {
    return (
        <div className="max-h-[480px] overflow-auto rounded-lg border">
            <table className="w-full min-w-[500px] text-left text-xs">
                <thead className="sticky top-0 z-10 border-b bg-muted">
                    <tr>
                        <th className="px-3 py-3 font-medium">
                            E-CODE
                        </th>

                        <th className="px-3 py-3 font-medium">
                            Description
                        </th>

                        <th className="px-3 py-3 text-right font-medium">
                            QTY
                        </th>

                        <th className="px-3 py-3 font-medium">
                            UNIT
                        </th>
                    </tr>
                </thead>

                <tbody className="divide-y">
                    {items.length === 0 ? (
                        <tr>
                            <td
                                colSpan={4}
                                className="p-10 text-center text-muted-foreground"
                            >
                                No material records to display.
                            </td>
                        </tr>
                    ) : (
                        items.map((item) => (
                            <tr
                                key={item.id}
                                className="hover:bg-muted/40"
                            >
                                <td className="whitespace-nowrap px-3 py-3">
                                    <span
                                        className={`font-mono ${
                                            !item.material_code?.trim() ||
                                            item.is_manual_pr
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : ''
                                        }`}
                                    >
                                        {item.material_code?.trim() ||
                                            'Missing E-CODE'}
                                    </span>

                                    {item.is_manual_pr && (
                                        <p className="mt-1 text-[10px] text-amber-600">
                                            Manual procurement
                                        </p>
                                    )}
                                </td>

                                <td className="min-w-[180px] break-words px-3 py-3">
                                    {item.description}
                                </td>

                                <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums">
                                    {formatQuantity(item.quantity)}
                                </td>

                                <td className="whitespace-nowrap px-3 py-3">
                                    {item.unit}
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}

// ==========================================
// SUMMARY COMPONENT
// ==========================================

function Summary({
    label,
    value,
    warning = false,
}: {
    label: string;
    value: number;
    warning?: boolean;
}) {
    return (
        <div className="rounded-md border p-3">
            <p className="text-[11px] text-muted-foreground">
                {label}
            </p>

            <p
                className={`mt-1 text-xl font-semibold tabular-nums ${
                    warning && value > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : ''
                }`}
            >
                {value}
            </p>
        </div>
    );
}

// ==========================================
// READINESS STATUS
// ==========================================

function ReadinessStatus({
    readiness,
}: {
    readiness: Readiness;
}) {
    const ready = readiness === 'ready';
    const review = readiness === 'needs_review';

    const Icon = ready
        ? CheckCircle2
        : review
          ? AlertCircle
          : Clock;

    const label = ready
        ? 'Ready for Requisition'
        : review
          ? 'Needs Review'
          : 'Awaiting BOM';

    return (
        <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                ready
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
            }`}
        >
            <Icon size={13} />
            {label}
        </span>
    );
}

// ==========================================
// REVISION STATUS
// ==========================================

function RevisionStatus({
    status,
}: {
    status: string;
}) {
    const active = status === 'active';

    return (
        <span
            className={`rounded-md border px-2 py-1 text-[10px] font-medium capitalize ${
                active
                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-border bg-muted text-muted-foreground'
            }`}
        >
            {status}
        </span>
    );
}
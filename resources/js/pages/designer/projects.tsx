import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    Search,
    ChevronRight,
    CheckCircle2,
    Clock,
    FolderKanban,
    X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type ProjectDocument = {
    id: number;
    document_type: string;
    title: string | null;
    original_name: string;
    is_active: boolean;
    archived_at?: string | null;
    superseded_at?: string | null;
    bom_items_count?: number;
    bom_items?: { id: number }[];
};

type Project = {
    id: number;
    project_code: string;
    project_name: string;
    client_name: string;
    client_branch: string | null;
    classification: string;
    city: string | null;
    province: string | null;
    cluster: string | null;
    status: string;
    current_stage: string;
    progress: number;
    documents: ProjectDocument[];
};

type PageProps = {
    projects: Project[];
    options: {
        statuses: Record<string, string>;
        system_types: Record<string, string>;
        stages: {
            value: string;
            label: string;
            roles: string[];
        }[];
    };
};

// ==========================================
// DOCUMENT STATUS HELPERS
// ==========================================

function isActive(document: ProjectDocument) {
    return (
        document.is_active !== false &&
        !document.archived_at &&
        !document.superseded_at
    );
}

function hasBom(project: Project) {
    return (project.documents ?? []).some((document) => {
        if (
            document.document_type !== 'bom' ||
            !isActive(document)
        ) {
            return false;
        }

        const itemCount =
            document.bom_items_count ??
            document.bom_items?.length;

        return itemCount !== undefined && itemCount > 0;
    });
}

function hasPlans(project: Project) {
    return (project.documents ?? []).some(
        (document) =>
            document.document_type === 'plans_drawings' &&
            isActive(document)
    );
}

function formatLabel(value?: string | null) {
    if (!value) return '—';

    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// ==========================================
// PROJECTS PAGE
// ==========================================

export default function DesignerProjects() {
    const { projects = [], options } =
        usePage<PageProps>().props;

    const { url } = usePage();

    const initialFilter =
        new URLSearchParams(url.split('?')[1] ?? '')
            .get('filter') ?? 'all';

    const [search, setSearch] = useState('');

    const [classification, setClassification] =
        useState('all');

    const [status, setStatus] = useState('all');

    const [documentation, setDocumentation] =
        useState(
            ['all', 'pending', 'bom', 'plans', 'complete']
                .includes(initialFilter)
                ? initialFilter
                : 'all'
        );

    // ==========================================
    // FILTER PROJECTS
    // ==========================================

    const filteredProjects = projects.filter((project) => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            project.project_code,
            project.project_name,
            project.client_name,
            project.client_branch,
            project.city,
            project.province,
            project.cluster,
        ].some((value) =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        const matchesClassification =
            classification === 'all' ||
            project.classification?.toLowerCase() ===
                classification;

        const matchesStatus =
            status === 'all' ||
            project.status === status;

        const bomUploaded = hasBom(project);
        const plansUploaded = hasPlans(project);

        const matchesDocumentation =
            documentation === 'all' ||
            (documentation === 'pending' &&
                (!bomUploaded || !plansUploaded)) ||
            (documentation === 'bom' && !bomUploaded) ||
            (documentation === 'plans' && !plansUploaded) ||
            (documentation === 'complete' &&
                bomUploaded &&
                plansUploaded);

        return (
            matchesSearch &&
            matchesClassification &&
            matchesStatus &&
            matchesDocumentation
        );
    });

    const hasFilters =
        search !== '' ||
        classification !== 'all' ||
        status !== 'all' ||
        documentation !== 'all';

    function clearFilters() {
        setSearch('');
        setClassification('all');
        setStatus('all');
        setDocumentation('all');
    }

    function stageLabel(stage: string) {
        return (
            options?.stages?.find(
                (item) => item.value === stage
            )?.label ?? formatLabel(stage)
        );
    }

    return (
        <>
            <Head title="Projects" />

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                        Survey & Design
                    </p>

                    <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                        Projects
                    </h1>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Browse registered projects and access
                        design documentation.
                    </p>
                </header>

                {/* PROJECT DIRECTORY */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

                    {/* TABLE HEADER */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                        <div>
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <FolderKanban
                                    size={17}
                                    className="text-muted-foreground"
                                />

                                Registered Projects
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Select a project to manage its
                                design documents.
                            </p>
                        </div>

                        <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                            {projects.length}{' '}
                            {projects.length === 1
                                ? 'project'
                                : 'projects'}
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
                                aria-label="Search projects"
                                placeholder="Search project, client, or site..."
                                className="pl-9"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                            />
                        </div>

                        {/* CLASSIFICATION FILTER */}

                        <select
                            aria-label="Classification"
                            value={classification}
                            onChange={(event) =>
                                setClassification(
                                    event.target.value
                                )
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">
                                All Classifications
                            </option>

                            <option value="internal">
                                Internal
                            </option>

                            <option value="external">
                                External
                            </option>
                        </select>

                        {/* DOCUMENTATION FILTER */}

                        <select
                            aria-label="Documentation status"
                            value={documentation}
                            onChange={(event) =>
                                setDocumentation(
                                    event.target.value
                                )
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">
                                All Documentation
                            </option>

                            <option value="pending">
                                Incomplete Documentation
                            </option>

                            <option value="bom">
                                Pending BOM
                            </option>

                            <option value="plans">
                                Pending Plans & Drawings
                            </option>

                            <option value="complete">
                                Documentation Complete
                            </option>
                        </select>

                        {/* PROJECT STATUS FILTER */}

                        <select
                            aria-label="Project status"
                            value={status}
                            onChange={(event) =>
                                setStatus(event.target.value)
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                            <option value="all">
                                All Statuses
                            </option>

                            {Object.entries(
                                options?.statuses ?? {}
                            ).map(([value, label]) => (
                                <option
                                    key={value}
                                    value={value}
                                >
                                    {label}
                                </option>
                            ))}
                        </select>

                        {hasFilters && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={clearFilters}
                            >
                                <X size={14} />
                                Clear
                            </Button>
                        )}
                    </div>

                    {/* PROJECTS TABLE */}

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                <tr>
                                    {[
                                        'Project',
                                        'Client & Site',
                                        'Current Stage',
                                        'Status',
                                        'BOM',
                                        'Plans & Drawings',
                                        'Actions',
                                    ].map((heading) => (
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

                                {filteredProjects.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-16 text-center"
                                        >
                                            <FolderKanban
                                                size={36}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                {projects.length
                                                    ? 'No matching projects'
                                                    : 'No registered projects'}
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {projects.length
                                                    ? 'Try adjusting your search or filters.'
                                                    : 'Projects registered by the Project Planner will appear here.'}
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
                                ) : (
                                    filteredProjects.map((project) => (
                                        <tr
                                            key={project.id}
                                            className="cursor-pointer transition-colors hover:bg-muted/50"
                                            onClick={() =>
                                                router.visit(
                                                    `/designer/projects/${project.id}`
                                                )
                                            }
                                        >

                                            {/* PROJECT */}

                                            <td className="min-w-[240px] px-4 py-4">
                                                <p className="font-mono text-[11px] text-muted-foreground">
                                                    {project.project_code}
                                                </p>

                                                <Link
                                                    href={`/designer/projects/${project.id}`}
                                                    onClick={(event) =>
                                                        event.stopPropagation()
                                                    }
                                                    className="mt-1 block text-sm font-medium hover:underline"
                                                >
                                                    {project.project_name}
                                                </Link>

                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    {formatLabel(
                                                        project.classification
                                                    )}
                                                </p>
                                            </td>

                                            {/* CLIENT AND SITE */}

                                            <td className="min-w-[150px] px-4 py-4">
                                                <p className="text-xs font-medium">
                                                    {project.client_name || '—'}
                                                </p>

                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    {[
                                                        project.city,
                                                        project.province,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(', ') || '—'}
                                                </p>
                                            </td>

                                            {/* CURRENT STAGE */}

                                            <td className="min-w-[140px] px-4 py-4">
                                                <span className="text-xs">
                                                    {stageLabel(
                                                        project.current_stage
                                                    )}
                                                </span>
                                            </td>

                                            {/* PROJECT STATUS */}

                                            <td className="whitespace-nowrap px-4 py-4">
                                                <ProjectStatus
                                                    status={project.status}
                                                    label={
                                                        options?.statuses?.[
                                                            project.status
                                                        ] ??
                                                        formatLabel(
                                                            project.status
                                                        )
                                                    }
                                                />
                                            </td>

                                            {/* BOM STATUS */}

                                            <td className="px-4 py-4">
                                                <DocumentStatus
                                                    uploaded={hasBom(project)}
                                                />
                                            </td>

                                            {/* PLANS STATUS */}

                                            <td className="px-4 py-4">
                                                <DocumentStatus
                                                    uploaded={hasPlans(project)}
                                                />
                                            </td>

                                            {/* NAVIGATION */}

                                            <td className="px-4 py-4">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    asChild
                                                >
                                                    <Link
                                                        href={`/designer/projects/${project.id}`}
                                                        title="Open Project"
                                                        aria-label={`Open ${project.project_name}`}
                                                        onClick={(event) =>
                                                            event.stopPropagation()
                                                        }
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
                            Showing {filteredProjects.length} of{' '}
                            {projects.length} projects
                        </span>

                        <span>
                            Read-only project information
                        </span>
                    </div>
                </section>
            </main>
        </>
    );
}

// ==========================================
// DOCUMENT STATUS COMPONENT
// ==========================================

function DocumentStatus({
    uploaded,
}: {
    uploaded: boolean;
}) {
    return (
        <span
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
                uploaded
                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            }`}
        >
            {uploaded ? (
                <CheckCircle2 size={12} />
            ) : (
                <Clock size={12} />
            )}

            {uploaded ? 'Uploaded' : 'Pending'}
        </span>
    );
}

// ==========================================
// PROJECT STATUS COMPONENT
// ==========================================

function ProjectStatus({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    const colors: Record<string, string> = {
        planned:
            'border-zinc-500/20 bg-zinc-500/10 text-muted-foreground',

        mobilizing:
            'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',

        ongoing:
            'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',

        on_hold:
            'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',

        completed:
            'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    };

    return (
        <span
            className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
                colors[status] ??
                'border-border bg-muted text-muted-foreground'
            }`}
        >
            {label}
        </span>
    );
}
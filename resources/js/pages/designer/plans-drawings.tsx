import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
    Search,
    FileText,
    DraftingCompass,
    Image as ImageIcon,
    FolderOpen,
    Download,
    Eye,
    ExternalLink,
    X,
    Maximize2,
    Minimize2,
    File,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ==========================================
// TYPES
// ==========================================

type Drawing = {
    id: number;
    project_id: number;
    project_code: string;
    project_name: string;
    client_name: string;
    title: string;
    original_name: string;
    file_type: 'pdf' | 'cad' | 'image' | 'other';
    extension: string;
    mime_type: string | null;
    file_size: number;
    revision: number;
    remarks: string | null;
    uploaded_by: string | null;
    created_at: string;
    can_preview: boolean;
    preview_url: string;
    download_url: string;
    project_url: string;
};

type PageProps = {
    documents: Drawing[];
};

type FileFilter = 'all' | 'pdf' | 'cad' | 'image';

const filters: {
    value: FileFilter;
    label: string;
}[] = [
    { value: 'all', label: 'All Files' },
    { value: 'pdf', label: 'PDF' },
    { value: 'cad', label: 'CAD' },
    { value: 'image', label: 'Images' },
];

// ==========================================
// HELPERS
// ==========================================

function formatSize(bytes: number) {
    if (bytes >= 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatDate(value: string) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function FileTypeIcon({
    type,
    size = 48,
}: {
    type: Drawing['file_type'];
    size?: number;
}) {
    if (type === 'pdf') {
        return (
            <FileText
                size={size}
                strokeWidth={1.4}
                className="text-red-600 dark:text-red-400"
            />
        );
    }

    if (type === 'cad') {
        return (
            <DraftingCompass
                size={size}
                strokeWidth={1.4}
                className="text-blue-600 dark:text-blue-400"
            />
        );
    }

    if (type === 'image') {
        return (
            <ImageIcon
                size={size}
                strokeWidth={1.4}
                className="text-emerald-600 dark:text-emerald-400"
            />
        );
    }

    return (
        <File
            size={size}
            strokeWidth={1.4}
            className="text-muted-foreground"
        />
    );
}

// ==========================================
// PLANS & DRAWINGS PAGE
// ==========================================

export default function PlansDrawings() {
    const { documents = [] } = usePage<PageProps>().props;

    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<FileFilter>('all');
    const [project, setProject] = useState('all');
    const [selected, setSelected] = useState<Drawing | null>(null);

    const projects = Array.from(
        new Map(
            documents.map((document) => [
                document.project_id,
                {
                    id: document.project_id,
                    name: document.project_name,
                },
            ])
        ).values()
    ).sort((a, b) => a.name.localeCompare(b.name));

    const filteredDocuments = documents.filter((document) => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            document.title,
            document.original_name,
            document.project_name,
            document.project_code,
            document.client_name,
        ].some((value) =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        const matchesType =
            filter === 'all' ||
            document.file_type === filter;

        const matchesProject =
            project === 'all' ||
            String(document.project_id) === project;

        return (
            matchesSearch &&
            matchesType &&
            matchesProject
        );
    });

    const hasFilters =
        search !== '' ||
        filter !== 'all' ||
        project !== 'all';

    function clearFilters() {
        setSearch('');
        setFilter('all');
        setProject('all');
    }

    return (
        <>
            <Head title="Plans & Drawings" />

            <main className="min-h-full min-w-0 space-y-6 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Survey & Design
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Plans & Drawings
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Engineering document library
                        </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                        <DraftingCompass size={16} />
                        {documents.length} active documents
                    </div>
                </header>

                {/* SEARCH AND PROJECT FILTER */}

                <section className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">

                        <div className="relative min-w-[220px] flex-1">
                            <Search
                                size={17}
                                className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                            />

                            <Input
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search drawings, projects or clients..."
                                aria-label="Search engineering documents"
                                className="pl-10"
                            />
                        </div>

                        <select
                            value={project}
                            onChange={(event) =>
                                setProject(event.target.value)
                            }
                            aria-label="Filter by project"
                            className="h-9 max-w-full rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="all">
                                All Projects
                            </option>

                            {projects.map((item) => (
                                <option
                                    key={item.id}
                                    value={item.id}
                                >
                                    {item.name}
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

                    {/* FILE TYPE FILTERS */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                        <div className="flex flex-wrap gap-2">
                            {filters.map((item) => {
                                const count =
                                    item.value === 'all'
                                        ? documents.length
                                        : documents.filter(
                                            (document) =>
                                                document.file_type ===
                                                item.value
                                        ).length;

                                return (
                                    <button
                                        key={item.value}
                                        type="button"
                                        aria-pressed={
                                            filter === item.value
                                        }
                                        onClick={() =>
                                            setFilter(item.value)
                                        }
                                        className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                                            filter === item.value
                                                ? 'border-red-700/30 bg-red-500/10 text-red-700 dark:text-red-400'
                                                : 'border-border bg-card text-muted-foreground hover:bg-muted'
                                        }`}
                                    >
                                        {item.label}

                                        <span className="tabular-nums opacity-70">
                                            {count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <p className="text-xs text-muted-foreground">
                            {filteredDocuments.length} results
                        </p>
                    </div>
                </section>

                {/* DOCUMENT GALLERY */}

                {filteredDocuments.length === 0 ? (
                    <section className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-20 text-center">

                        <FolderOpen
                            size={48}
                            strokeWidth={1.4}
                            className="mb-4 text-muted-foreground/50"
                        />

                        <h2 className="text-base font-semibold">
                            {documents.length
                                ? 'No matching documents'
                                : 'No engineering documents yet'}
                        </h2>

                        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                            {documents.length
                                ? 'Try adjusting your search or filters.'
                                : 'Active plans and drawings uploaded from Project Details will appear here.'}
                        </p>

                        {hasFilters ? (
                            <Button
                                variant="outline"
                                size="sm"
                                className="mt-5"
                                onClick={clearFilters}
                            >
                                Clear Filters
                            </Button>
                        ) : (
                            <Button
                                variant="outline"
                                size="sm"
                                className="mt-5"
                                asChild
                            >
                                <Link href="/designer/projects">
                                    <FolderOpen size={15} />
                                    Browse Projects
                                </Link>
                            </Button>
                        )}
                    </section>
                ) : (
                    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                        {filteredDocuments.map((document) => (
                            <DocumentCard
                                key={document.id}
                                document={document}
                                onPreview={() =>
                                    setSelected(document)
                                }
                            />
                        ))}
                    </section>
                )}

                {/* FOOTER */}

                <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
                    <span>
                        Showing {filteredDocuments.length} of{' '}
                        {documents.length} documents
                    </span>

                    <span>
                        Active document revisions only
                    </span>
                </footer>
            </main>

            {/* FILE VIEWER */}

            {selected && (
                <DocumentViewer
                    document={selected}
                    onClose={() => setSelected(null)}
                />
            )}
        </>
    );
}

// ==========================================
// DOCUMENT GALLERY CARD
// ==========================================

function DocumentCard({
    document,
    onPreview,
}: {
    document: Drawing;
    onPreview: () => void;
}) {
    const [imageError, setImageError] = useState(false);

    return (
        <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md">

            {/* DOCUMENT COVER */}

            <button
                type="button"
                disabled={!document.can_preview}
                onClick={onPreview}
                aria-label={`Preview ${document.original_name}`}
                className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden border-b bg-muted/40 disabled:cursor-default"
            >
                {document.file_type === 'image' &&
                !imageError ? (
                    <img
                        src={document.preview_url}
                        alt={document.original_name}
                        loading="lazy"
                        onError={() => setImageError(true)}
                        className="h-full w-full object-contain p-3"
                    />
                ) : (
                    <div className="flex flex-col items-center gap-3">
                        <div className="flex h-24 w-20 items-center justify-center rounded-lg border bg-card shadow-sm">
                            <FileTypeIcon
                                type={document.file_type}
                            />
                        </div>

                        <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                            {document.extension || 'File'}
                        </span>
                    </div>
                )}

                <span className="absolute top-3 right-3 rounded-md border bg-background/90 px-2 py-1 text-[10px] font-medium">
                    REV. {String(document.revision ?? 1).padStart(2, '0')}
                </span>

                {document.can_preview && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                        <span className="flex items-center gap-2 rounded-md bg-background px-3 py-2 text-xs font-medium text-foreground shadow">
                            <Eye size={15} />
                            Preview
                        </span>
                    </div>
                )}
            </button>

            {/* DOCUMENT INFORMATION */}

            <div className="flex flex-1 flex-col gap-3 p-4">
                <div>
                    <h2
                        className="line-clamp-2 break-words text-sm font-semibold"
                        title={document.title || document.original_name}
                    >
                        {document.title || document.original_name}
                    </h2>

                    <p
                        className="mt-1 truncate text-xs text-muted-foreground"
                        title={document.original_name}
                    >
                        {document.original_name}
                    </p>
                </div>

                <Link
                    href={document.project_url}
                    className="flex items-start gap-2 rounded-md bg-muted/50 p-2.5 transition-colors hover:bg-muted"
                >
                    <FolderOpen
                        size={15}
                        className="mt-0.5 shrink-0 text-muted-foreground"
                    />

                    <div className="min-w-0">
                        <p className="text-[10px] text-muted-foreground">
                            {document.project_code}
                        </p>

                        <p className="mt-0.5 line-clamp-2 text-xs font-medium">
                            {document.project_name}
                        </p>
                    </div>
                </Link>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>
                        {formatSize(document.file_size)}
                    </span>

                    <span>
                        {formatDate(document.created_at)}
                    </span>
                </div>

                {/* CARD ACTIONS */}

                <div className="flex items-center gap-1 border-t pt-3">

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!document.can_preview}
                        title={
                            document.can_preview
                                ? 'Preview file'
                                : 'Download to view this format'
                        }
                        onClick={onPreview}
                    >
                        <Eye size={15} />
                        Preview
                    </Button>

                    <div className="flex-1" />

                    <Button
                        variant="ghost"
                        size="icon"
                        asChild
                    >
                        <a
                            href={document.download_url}
                            title="Download original file"
                            aria-label={`Download ${document.original_name}`}
                        >
                            <Download size={16} />
                        </a>
                    </Button>

                    <Button
                        variant="ghost"
                        size="icon"
                        asChild
                    >
                        <Link
                            href={document.project_url}
                            title="Open Project"
                            aria-label={`Open ${document.project_name}`}
                        >
                            <ExternalLink size={16} />
                        </Link>
                    </Button>
                </div>
            </div>
        </article>
    );
}

// ==========================================
// FULL DOCUMENT VIEWER
// ==========================================

function DocumentViewer({
    document,
    onClose,
}: {
    document: Drawing;
    onClose: () => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);

    const [expanded, setExpanded] = useState(false);
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
        const element = dialog.current;

        if (element && !element.open) {
            element.showModal();
        }

        return () => {
            if (element?.open) {
                element.close();
            }
        };
    }, []);

    return (
        <dialog
            ref={dialog}
            aria-labelledby="drawing-preview-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            className={`fixed inset-0 m-auto overflow-hidden border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/70 ${
                expanded
                    ? 'h-[100dvh] max-h-none w-screen max-w-none rounded-none'
                    : 'h-[92dvh] max-h-none w-[96vw] max-w-[1600px] rounded-xl'
            }`}
        >
            <div className="flex h-full min-h-0 flex-col">

                {/* VIEWER HEADER */}

                <header className="flex shrink-0 items-center gap-3 border-b bg-card px-4 py-3">

                    <FileTypeIcon
                        type={document.file_type}
                        size={25}
                    />

                    <div className="min-w-0 flex-1">
                        <h2
                            id="drawing-preview-title"
                            className="truncate text-sm font-semibold"
                        >
                            {document.original_name}
                        </h2>

                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {document.project_name}
                            {' · '}
                            Revision {document.revision ?? 1}
                            {' · '}
                            {formatSize(document.file_size)}
                        </p>
                    </div>

                    <Button
                        variant="ghost"
                        size="icon"
                        asChild
                    >
                        <a
                            href={document.download_url}
                            title="Download original"
                            aria-label="Download original"
                        >
                            <Download size={18} />
                        </a>
                    </Button>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title={
                            expanded
                                ? 'Restore viewer'
                                : 'Maximize viewer'
                        }
                        aria-label={
                            expanded
                                ? 'Restore viewer'
                                : 'Maximize viewer'
                        }
                        onClick={() =>
                            setExpanded(!expanded)
                        }
                    >
                        {expanded ? (
                            <Minimize2 size={18} />
                        ) : (
                            <Maximize2 size={18} />
                        )}
                    </Button>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Close preview"
                        aria-label="Close preview"
                        onClick={onClose}
                    >
                        <X size={20} />
                    </Button>
                </header>

                {/* DOCUMENT CONTENT */}

                <div className="min-h-0 flex-1 overflow-auto bg-zinc-200 dark:bg-zinc-900">

                    {document.file_type === 'pdf' ? (
                        <iframe
                            src={document.preview_url}
                            title={document.original_name}
                            className="h-full w-full border-0"
                        />
                    ) : document.file_type === 'image' &&
                      !imageError ? (
                        <div className="flex min-h-full items-center justify-center p-5">
                            <img
                                src={document.preview_url}
                                alt={document.original_name}
                                onError={() => setImageError(true)}
                                className="max-h-[78dvh] max-w-full object-contain shadow-lg"
                            />
                        </div>
                    ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
                            <FileTypeIcon
                                type={document.file_type}
                            />

                            <p className="text-sm font-medium">
                                Preview unavailable
                            </p>

                            <Button asChild>
                                <a href={document.download_url}>
                                    <Download size={16} />
                                    Download Original
                                </a>
                            </Button>
                        </div>
                    )}
                </div>

                {/* VIEWER FOOTER */}

                <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-card px-4 py-2 text-xs text-muted-foreground">
                    <span>
                        {document.file_type === 'pdf'
                            ? 'Use the PDF viewer controls to zoom and navigate pages.'
                            : 'Original engineering document'}
                    </span>

                    <a
                        href={document.download_url}
                        className="font-medium hover:underline"
                    >
                        Download if preview is unavailable
                    </a>
                </footer>
            </div>
        </dialog>
    );
}
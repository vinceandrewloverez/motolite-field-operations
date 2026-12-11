import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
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
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { SectionCard } from '@/components/shared/section-card';
import { TableToolbar } from '@/components/shared/table-toolbar';
import { EmptyState } from '@/components/shared/empty-state';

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

            <PageContainer>
                <PageHeader eyebrow="Survey & Design" title="Plans & Drawings"
                    description="Engineering document library"
                    actions={<Badge variant="outline" className="bg-card"><DraftingCompass /> {documents.length} active documents</Badge>} />
                <SectionCard noPadding>
                    <TableToolbar search={search} onSearchChange={setSearch}
                        searchPlaceholder="Search drawings, projects or clients..."
                        filters={<>
                            <select value={project} onChange={event => setProject(event.target.value)} aria-label="Filter by project" className="h-9 max-w-full rounded-md border border-input bg-background px-3 text-xs">
                                <option value="all">All Projects</option>
                                {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                            </select>
                            {hasFilters && <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><X /> Clear</Button>}
                        </>} />
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                            {filters.map(item => <Button key={item.value} type="button" size="sm" variant={filter === item.value ? 'default' : 'outline'} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>
                                {item.label} <span className="tabular-nums opacity-80">{item.value === 'all' ? documents.length : documents.filter(d => d.file_type === item.value).length}</span>
                            </Button>)}
                        </div>
                        <p className="text-xs text-muted-foreground">{filteredDocuments.length} results</p>
                    </div>
                </SectionCard>

                {/* DOCUMENT GALLERY */}

                {filteredDocuments.length === 0 ? (
                    <SectionCard noPadding>
                        <EmptyState icon={FolderOpen}
                            title={documents.length ? 'No matching documents' : 'No engineering documents yet'}
                            description={documents.length ? 'Try adjusting your search or filters.' : 'Active plans and drawings uploaded from Project Details will appear here.'}
                            action={hasFilters ? <Button variant="outline" size="sm" onClick={clearFilters}>Clear Filters</Button> : <Button variant="outline" size="sm" asChild><Link href="/designer/projects"><FolderOpen /> Browse Projects</Link></Button>} />
                    </SectionCard>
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
            </PageContainer>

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
        <Card className="group min-w-0 gap-0 overflow-hidden rounded-lg py-0 shadow-none transition-shadow hover:shadow-sm">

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
        </Card>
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
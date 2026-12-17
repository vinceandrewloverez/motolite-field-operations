import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Lock, FileSpreadsheet, DraftingCompass, Upload, CheckCircle2, FileText, ChevronRight, CloudUpload, Download, Plus, Eye, MoreVertical, Pencil, Archive, Maximize2, Minimize2, X, RefreshCw } from 'lucide-react';
import { useRef, useState, useEffect, type FormEvent, type Dispatch, type SetStateAction } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { SectionCard } from '@/components/shared/section-card';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { DataTable, type DataTableColumn } from '@/components/shared/data-table';

import DesignDocumentManager, {type Document, requiredKinds, isActive, documentLabel, documentStatus} from '@/components/projects/design-document-manager';
type Project = { id: number; project_code: string; project_name: string; status: string; current_stage: string; hold_reason: string | null; progress: number; documents_count: number; documents: Document[]; creator: { name: string } | null } & Record<string, unknown>;
type Props = { project: Project; options: { statuses: Record<string,string>; system_types: Record<string,string>; stages: {value:string;label:string}[] } };
const groups = [
    { title: 'Project Information', fields: [['Client Name','client_name'],['Client Branch','client_branch'],['Classification','classification'],['Job Type','job_type'],['Site Type','site_type'],['Client Segment','client_segment'],['Cluster','cluster']] },
    { title: 'Site Location', fields: [['Site Address','site_address'],['Street / Building','street'],['Barangay','barangay'],['Town / City','city'],['Province','province'],['Region','region'],['Latitude','latitude'],['Longitude','longitude']] },
    { title: 'System Specifications', fields: [['System Type','system_type'],['System Capacity','capacity'],['PV Modules','pv_modules'],['Inverters','inverters'],['Batteries','batteries']] },
    { title: 'Project Schedule', fields: [['Proposed Start Date','start_date'],['Target Completion Date','target_date'],['Completed On','completed_at']] },
];

export default function DesignerProjectDetails() {
    const { project, options } = usePage<Props>().props;
    const documents = project.documents ?? [];
    const available = requiredKinds.filter(kind => {
        const files = documents.filter(d => d.document_type === kind && isActive(d));
        return files.length > 0 && (kind !== 'bom' || files.every(d => (d.bom_items?.length ?? 0) > 0));
    });
    const verified = available.filter(kind => documents.filter(d => d.document_type === kind && isActive(d)).every(d => d.review_status === 'verified'));
    const stage = options.stages.find(s => s.value === project.current_stage)?.label ?? project.current_stage.replaceAll('_',' ');
    function display(key: string) {
        const value = project[key];
        if (value === null || value === undefined || value === '') return '—';
        return key === 'system_type' ? options.system_types[String(value)] ?? String(value) : String(value);
    }
    return <>
        <Head title={project.project_name} />
        <PageContainer>
            <div><Button variant="ghost" size="sm" asChild><Link href="/designer/projects"><ArrowLeft size={16}/> Back to Projects</Link></Button></div>
            <header className="space-y-3 border-b pb-4">
                <PageHeader eyebrow={project.project_code} title={project.project_name} description={`${display('classification')} · ${display('client_segment')}`} actions={<StatusBadge status={project.status} label={options.statuses[project.status] ?? project.status} tone={project.status === 'mobilizing' ? 'info' : undefined}/>}/>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                    <CheckCircle2 size={14} className="text-green-700 dark:text-green-400"/><span>Registration</span><ChevronRight size={13}/><span className="font-medium text-foreground">{stage}</span><span className="ml-auto">Progress: {project.progress}% · {documents.length} documents</span>
                </div>
                {project.hold_reason && <p className="text-xs text-amber-700 dark:text-amber-400">{project.hold_reason}</p>}
            </header>
            <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <section className="min-w-0 space-y-3">
                    <div><h2 className="text-base font-semibold">Design Documentation</h2><p className="text-xs text-muted-foreground">Upload existing files prepared outside the system.</p></div>
                    <div className="rounded-lg border p-3 space-y-2">
                        <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-medium">Required documentation</span><span>{available.length}/{requiredKinds.length} available · {verified.length}/{requiredKinds.length} verified</span></div>
                        <progress aria-label="Required document availability" className="w-full" max={requiredKinds.length} value={available.length}/>
                        <p className="text-xs text-muted-foreground">Correction form is conditional. Planner review is separate from upload completion.</p>
                    </div>
                    <DesignDocumentManager key={project.id} projectId={project.id} documents={documents} role="designer" locked={project.status === "completed"}/>
                </section>
                <SectionCard title="Project Details" actions={<Lock size={15} className="text-muted-foreground"/>}>
                    {groups.map((group,i) => <details key={group.title} open={i===0 || undefined} className="border-t py-3"><summary className="cursor-pointer text-sm font-medium">{group.title}</summary><dl className="mt-3 space-y-2">{group.fields.map(([label,key]) => <div key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-2 text-xs"><dt className="text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words font-medium">{display(key)}</dd></div>)}</dl></details>)}
                    <p className="border-t pt-3 text-xs text-muted-foreground">Managed by Project Planner · {project.creator?.name ?? '—'}</p>
                </SectionCard>
            </div>
            <SectionCard title="Document History" actions={<span className="text-xs text-muted-foreground">{documents.length} files</span>} noPadding>
                <DataTable columns={historyColumns(project.id)} data={[...documents].sort((a,b)=>b.id-a.id)} rowKey={d=>d.id} emptyMessage="No documents uploaded yet" />
            </SectionCard>
        </PageContainer>
    </>;
}

function historyColumns(projectId: number): DataTableColumn<Document>[] {
    return [
        { key:'filename', header:'Filename', className:'break-all font-medium', cell:d=>d.title || d.original_name },
        { key:'type', header:'Type', className:'whitespace-nowrap', cell:d=>documentLabel(d.document_type) },
        { key:'size', header:'Size', className:'whitespace-nowrap', cell:d=>`${(d.file_size/1024).toFixed(1)} KB` },
        { key:'uploaded', header:'Uploaded', className:'whitespace-nowrap', cell:d=>d.created_at?.slice(0,10) ?? '—' },
        { key:'revision', header:'Revision', cell:d=>d.revision ?? 1 },
        { key:'status', header:'Status', cell:d=><StatusBadge status={documentStatus(d)}/> },
        { key:'remarks', header:'Remarks', className:'break-words', cell:d=>d.remarks || '—' },
        { key:'action', header:'Action', cell:d=><Button variant="outline" size="sm" asChild><a href={`/designer/projects/${projectId}/documents/${d.id}/download`} aria-label={`Download ${d.original_name}`}><Download size={14}/> Download</a></Button> },
    ];
}


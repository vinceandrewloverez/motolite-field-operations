import { createPortal } from 'react-dom';
import { useForm } from '@inertiajs/react';
import { createContext, useContext, useRef, useState, useEffect, type FormEvent, type Dispatch, type SetStateAction } from 'react';
import { ArrowLeft, Lock, FileSpreadsheet, DraftingCompass, Upload, CheckCircle2, FileText, ChevronRight, CloudUpload, Download, Plus, Eye, MoreVertical, Pencil, Archive, Maximize2, Minimize2, X, RefreshCw, LayoutGrid, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/shared/section-card';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
type BomItem = { id: number; material_code: string | null; description: string; quantity: string | number; unit: string; source_row: number; is_manual_pr: boolean; is_verified: boolean };
export type Document = { id: number; document_type: string; title: string; original_name: string; file_size: number; remarks: string | null; created_at: string; is_active: boolean; revision: number; archived_at?: string | null; superseded_at?: string | null; mime_type?: string | null; bom_items?: BomItem[]; review_status?: string; review_remarks?: string | null; reviewed_at?: string | null };
const documentTypes = {
    site_survey_report: 'Site Survey Report',
    site_assessment_report: 'Site Assessment Report',
    detailed_design: 'Approved Detailed Design',
    bom: 'Final Approved Bill of Materials (BOM)',
    plans_drawings: 'Approved Layout Plans',
    single_line_diagram: 'Single Line Diagram (SLD)',
    technical_specifications: 'Technical Specifications',
    design_handover: 'Design Handover Form / Checklist',
    design_correction: 'Design Revision / Correction Form',
} as const;
type Kind = keyof typeof documentTypes;
export const requiredKinds = (Object.keys(documentTypes) as Kind[]).filter(k => k !== 'design_correction');
export function documentLabel(kind: string) {
    return documentTypes[kind as Kind] ?? (kind === 'proposal' ? 'Proposal' : kind);
}
function ReviewStatus({file}: {file: Document}) {
    const status = file.review_status ?? 'pending';
    return <div className="mt-1 space-y-1 text-xs"><span className={status === 'verified' ? 'text-emerald-700 dark:text-emerald-400' : status === 'returned' ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}>{status === 'verified' ? 'Verified by Planner' : status === 'returned' ? 'Returned for correction' : 'Pending Planner review'}</span>{file.review_remarks && <p className="break-words whitespace-pre-wrap text-muted-foreground">Review: {file.review_remarks}</p>}</div>;
}


const DocumentContext = createContext<{role: 'planner'|'designer'; locked: boolean; onReview?: (file: Document, status: 'verified'|'returned')=>void}>({role:'designer',locked:false});
export default function DesignDocumentManager({projectId, documents, role, locked=false, onReview}: {projectId:number; documents:Document[]; role:'planner'|'designer'; locked?:boolean; onReview?:(file:Document,status:'verified'|'returned')=>void}) {
 const [view,setView]=useState<'card'|'list'>('card');
 return <DocumentContext.Provider value={{role,locked,onReview}}><div className="space-y-3 min-w-0"><div className="flex justify-end gap-1" role="group" aria-label="Document view"><Button type="button" size="sm" variant={view==='card'?'default':'outline'} aria-pressed={view==='card'} onClick={()=>setView('card')}><LayoutGrid size={16}/> Cards</Button><Button type="button" size="sm" variant={view==='list'?'default':'outline'} aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16}/> List</Button></div><div className={view==='card'?'grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 items-stretch':'space-y-2 min-w-0'}>{(Object.keys(documentTypes) as Kind[]).map(kind=>kind==='bom'?<BomUpload key={kind} projectId={projectId} documents={documents.filter(d=>d.document_type===kind && isActive(d))}/>:<UploadSection key={kind} projectId={projectId} kind={kind} documents={documents.filter(d=>d.document_type===kind && isActive(d))}/>)}</div></div></DocumentContext.Provider>;
}
function UploadSection({projectId,kind,documents}:{projectId:number;kind:Kind;documents:Document[]}) {
    const {role, locked} = useContext(DocumentContext);
    const bom = kind === 'bom';
    const title = documentTypes[kind];
    const Icon = bom ? FileSpreadsheet : DraftingCompass;
    const fileInput = useRef<HTMLInputElement>(null);
    const [adding, setAdding] = useState(false);
    const [replacement, setReplacement] = useState<Document | null>(null);
    const showUpload = !locked && adding;
    const form = useForm<{document_type:Kind;file:File|null;remarks:string}>({document_type:kind,file:null,remarks:''});
    function submit(e:FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!form.data.file || form.processing) return;
        form.post(`/${role}/projects/${projectId}/documents${replacement ? `/${replacement.id}/replace` : ''}`, {forceFormData:true,preserveScroll:true,onSuccess:()=>{setAdding(false);setReplacement(null);form.reset();if(fileInput.current) fileInput.current.value='';}});
    }
    return <SectionCard className="min-w-0 h-full flex flex-col overflow-visible" contentClassName="flex flex-1 flex-col gap-3">
        <div className="flex items-start gap-3"><Icon size={22} className="mt-1 shrink-0 text-muted-foreground"/><div className="flex-1"><h3 className="font-semibold">{title}</h3><p className="text-xs text-muted-foreground">{kind === 'design_correction' ? 'Conditional — when revisions are required' : 'Required design deliverable'}</p></div><StatusBadge status={documents.length?'uploaded':kind === 'design_correction'?'conditional':'pending'} tone={documents.length?'success':kind === 'design_correction'?undefined:'warning'}/></div>
        {documents.length > 0 && <>
            <div className="max-h-64 overflow-y-auto space-y-2">{documents.map(d => <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3"><FileText size={18} className="text-muted-foreground"/><div className="min-w-0 flex-1"><p className="break-all text-sm font-medium">{d.title || d.original_name}</p><p className="text-xs text-muted-foreground">{(d.file_size/1024).toFixed(1)} KB · {d.created_at?.slice(0,10)}</p><ReviewStatus file={d}/></div><DocumentActions projectId={projectId} file={d} disabled={showUpload || form.processing} onReplace={()=>{form.reset();form.clearErrors();setReplacement(d);setAdding(true);}}/></div>)}</div>
            {!locked && !showUpload && <Button type="button" variant="outline" size="sm" className="mt-auto self-start" onClick={()=>{setReplacement(null);setAdding(true);}}><Plus size={16}/> Add File</Button>}
        </>}
        {!documents.length && !showUpload && <p className="flex-1 rounded-md border border-dashed p-3 text-xs text-muted-foreground">No file uploaded</p>}
        {!documents.length && !locked && !showUpload && <Button type="button" variant="outline" size="sm" className="mt-auto self-start" onClick={()=>setAdding(true)}><Plus size={16}/> Upload File</Button>}
        {showUpload && <form onSubmit={submit} className="space-y-3">
            {replacement && <p className="text-sm font-medium">Replacing: {replacement.original_name}</p>}
            <div className="rounded-md border border-dashed p-3" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(form.processing)return;const file=e.dataTransfer.files[0];if(file){form.clearErrors('file');form.setData('file',file);if(fileInput.current)fileInput.current.value='';}}}><CloudUpload size={22} className="mx-auto mb-2 text-muted-foreground"/><label htmlFor={`${kind}-file`} className="mb-2 block text-center text-sm font-medium">Choose file or drop here</label><Input id={`${kind}-file`} ref={fileInput} type="file" accept={bom?'.xlsx,.xls,.csv':'.pdf,.dwg,.dxf,.png,.jpg,.jpeg,.docx,.xlsx,.xls,.csv'} disabled={form.processing} onChange={e=>{form.clearErrors('file');form.setData('file',e.target.files?.[0]??null);}}/><p className="mt-2 text-xs text-muted-foreground">{bom?'XLSX, XLS, CSV':'PDF, DWG, DXF, PNG, JPG, DOCX, XLSX, XLS, CSV'} · Max 10 MB per file</p>{form.data.file && <p className="mt-2 break-all text-xs font-medium">Selected: {form.data.file.name}</p>}</div>
            {form.errors.file && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{form.errors.file}</p>}{Object.entries(form.errors).filter(([k])=>k==='document').map(([k,v])=><p key={k} role="alert" className="text-xs text-red-700 dark:text-red-400">{String(v)}</p>)}
            {form.errors.document_type && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{form.errors.document_type}</p>}
            <label htmlFor={`${kind}-remarks`} className="block text-sm font-medium">Remarks (Optional)</label>
            <textarea id={`${kind}-remarks`} rows={1} maxLength={2000} value={form.data.remarks} onChange={e=>form.setData('remarks',e.target.value)} disabled={form.processing} className="w-full rounded-md border border-input bg-background p-2 text-sm" placeholder="Enter remarks..."/>
            {form.errors.remarks && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{form.errors.remarks}</p>}
            {form.progress && <progress className="w-full" max={100} value={form.progress.percentage ?? 0}/>}
            <div className="flex justify-end gap-2">{<Button type="button" variant="outline" size="sm" disabled={form.processing} onClick={()=>{form.reset();form.clearErrors();setAdding(false);setReplacement(null);}}>Cancel</Button>}<Button type="submit" size="sm" loading={form.processing} disabled={!form.data.file||form.processing}><Upload size={16}/>{form.processing?'Uploading...':replacement?'Confirm Replacement':`Upload ${title}`}</Button></div>
        </form>}
        {form.recentlySuccessful && <p role="status" className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400"><CheckCircle2 size={16}/> Document uploaded successfully.</p>}
        

    </SectionCard>;
}


function BomMaterials({ document, projectId, onReplace, disabled }: { document: Document; projectId: number; onReplace: () => void; disabled: boolean }) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const items = document.bom_items ?? [];
    const query = search.trim().toLowerCase();
    const filtered = items.filter(item => `${item.material_code ?? ''} ${item.description}`.toLowerCase().includes(query));
    return (
        <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                    <p className="break-all text-sm font-medium">{document.title || document.original_name}</p>
                    <p className="text-xs text-muted-foreground">{items.length ? `${items.length} extracted materials` : 'No parsed materials available'}</p>
                </div>
                <DocumentActions projectId={projectId} file={document} disabled={disabled} onReplace={onReplace} onPreview={()=>setOpen(!open)} />
            </div>
            <p className="text-xs text-muted-foreground">Revision {document.revision ?? 1}</p><ReviewStatus file={document}/>
            {open && (items.length ? <>
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search E-CODE or description..." aria-label="Search extracted materials" />
                <div className="max-h-96 overflow-auto rounded-md border">
                    <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-muted"><tr>{['E-CODE','Description','QTY','UNIT'].map(label => <th key={label} className="px-3 py-2 font-medium">{label}</th>)}</tr></thead>
                        <tbody className="divide-y">
                            {filtered.map(item => <tr key={item.id}>
                                <td className="whitespace-nowrap px-3 py-2"><span className={item.is_manual_pr || !item.material_code ? 'text-amber-700 dark:text-amber-400' : ''}>{item.material_code || 'Missing E-CODE'}</span>{item.is_manual_pr && <p className="text-amber-700 dark:text-amber-400">Manual procurement</p>}</td>
                                <td className="min-w-[180px] px-3 py-2">{item.description}</td>
                                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{String(item.quantity).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')}</td>
                                <td className="px-3 py-2">{item.unit}</td>
                            </tr>)}
                            {!filtered.length && <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">No matching materials.</td></tr>}
                        </tbody>
                    </table>
                </div>
                <p className="text-xs text-muted-foreground">Showing {filtered.length} of {items.length} materials. {items.some(item => !item.is_verified) ? 'Official GEMI validation is repeated on save.' : ''}</p>
            </> : <p className="text-xs text-muted-foreground">This document has no extracted rows. If it was uploaded before parsing was enabled, upload the original Excel BOM again.</p>)}
        </div>
    );
}


type Validation = { code_verified?: boolean; is_verified?: boolean; requires_review?: boolean; material_category?: string; validation_status?: string; master_description?: string | null; master_unit?: string | null; description_mismatch?: boolean; unit_mismatch?: boolean; warnings?: string[] };
const formatQty = (value: string | number) => String(value).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const resetValidation = {validation_status:undefined,code_verified:false,is_verified:false,requires_review:undefined,description_mismatch:false,unit_mismatch:false,master_description:null,master_unit:null,warnings:[]};
function editRow(row: ReviewRow, field: 'material_code'|'description'|'quantity'|'unit', value: string): ReviewRow {
    return {...row, ...resetValidation, ...(field === 'material_code' ? {description:'',unit:''} : {}), [field]:value};
}
const masterLocked = (row: ReviewRow) => row.code_verified === true && !row.unit_mismatch && !!row.master_unit;
type ReviewRow = Validation & { key: number; material_code: string; description: string; quantity: string; unit: string; source_row: number };

function BomUpload({projectId, documents}: {projectId:number; documents:Document[]}) {
    const {role, locked} = useContext(DocumentContext);
    const input = useRef<HTMLInputElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const nextKey = useRef(0);
    const [file, setFile] = useState<File|null>(null);
    const [rows, setRows] = useState<ReviewRow[]>([]);
    const [busy, setBusy] = useState(false);
    const [review, setReview] = useState(false);
    const [adding, setAdding] = useState(false);
    const [replacement, setReplacement] = useState<Document | null>(null);
    const showUpload = !locked && adding;
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const form = useForm({document_type:'bom', file:null as File|null, remarks:'', items:'[]'});
    useEffect(() => {
        if (review && !dialog.current?.open) dialog.current?.showModal();
        if (!review && dialog.current?.open) dialog.current.close();
    }, [review]);
    function discard() {
        if (form.processing) return;
        setReview(false); setAdding(false);setReplacement(null); setFile(null); setRows([]); setSearch(''); setError('');
        form.reset(); form.clearErrors();
        if (input.current) input.current.value = '';
    }
    async function preview(selected: File) {
        if (busy || review || form.processing) return;
        setError(''); setRows([]); setFile(null); setSearch(''); form.clearErrors();
        if (!/\.(xlsx|xls|csv)$/i.test(selected.name) || selected.size > 10*1024*1024) {
            setError('Choose an XLSX, XLS or CSV file up to 10 MB.'); return;
        }
        setBusy(true);
        try {
            const data = new FormData(); data.append('file', selected);
            const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
            const cookie = document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='));
            const headers: Record<string,string> = {'Accept':'application/json','X-Requested-With':'XMLHttpRequest'};
            if (cookie) headers['X-XSRF-TOKEN'] = decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
            else if (token) headers['X-CSRF-TOKEN'] = token;
            const response = await fetch(`/${role}/projects/${projectId}/bom/preview`, {method:'POST',body:data,headers,credentials:'same-origin'});
            const result = await response.json().catch(() => null);
            if (!response.ok) throw new Error(result?.errors?.file?.join(' ') || result?.message || `Preview failed (${response.status}).`);
            if (!Array.isArray(result?.items) || !result.items.length) throw new Error('No materials returned by the parser.');
            const parsed = result.items.map((r: Omit<ReviewRow,'key'>) => ({...r,key:nextKey.current++,material_code:String(r.material_code ?? ''),description:String(r.description ?? ''),quantity:formatQty(r.quantity ?? ''),unit:String(r.unit ?? ''),source_row:Number(r.source_row)||0}));
            setRows(parsed); setFile(selected); setReview(true);
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to preview BOM.'); }
        finally { setBusy(false); if(input.current) input.current.value=''; }
    }
    function update(key:number, field:'material_code'|'description'|'quantity'|'unit', value:string) {
        setRows(old => old.map(r => r.key===key ? editRow(r,field,value) : r));
    }
    function invalid(r:ReviewRow) {
        return !r.description.trim() || !r.unit.trim() || r.unit.trim().length>50 || r.material_code.trim().length>255 || !/^\d+(\.\d{1,4})?$/.test(r.quantity.trim()) || Number(r.quantity)<0.0001 || Number(r.quantity)>99999999999.9999;
    }
    const invalidCount=rows.filter(r=>invalid(r) || (!!r.material_code.trim() && !r.validation_status)).length;
    const visible=rows.filter(r=>`${r.material_code} ${r.description} ${r.unit}`.toLowerCase().includes(search.toLowerCase()));
    function confirm(e:FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if(!file || !rows.length || invalidCount || rows.length>5000 || form.processing) return;
        form.transform(data=>({...data,file,items:JSON.stringify(rows.map(({material_code,description,quantity,unit,source_row})=>({material_code:material_code.trim()||null,description:description.trim(),quantity:quantity.trim(),unit:unit.trim(),source_row})))}));
        form.post(`/${role}/projects/${projectId}/documents${replacement ? `/${replacement.id}/replace` : ''}`,{forceFormData:true,preserveScroll:true,onSuccess:()=>{setAdding(false);setReplacement(null);setReview(false);setRows([]);setFile(null);setSearch('');form.reset();}});
    }
    return <SectionCard className="min-w-0 h-full flex flex-col overflow-visible" contentClassName="flex flex-1 flex-col gap-3">
        <div className="flex items-center gap-3"><FileSpreadsheet size={22}/><div className="flex-1"><h3 className="font-semibold">Final Approved Bill of Materials (BOM)</h3><p className="text-xs text-muted-foreground">Review extracted materials before uploading.</p></div><StatusBadge status={documents.some(d=>d.bom_items?.length)?'BOM Available':'Awaiting BOM'} tone={documents.some(d=>d.bom_items?.length)?'success':'warning'}/></div>
        <div className="max-h-64 overflow-y-auto space-y-2">{documents.map(d=><BomMaterials key={d.id} document={d} projectId={projectId} disabled={showUpload || busy || review || form.processing} onReplace={()=>{setError('');setReplacement(d);setAdding(true);}}/>)}</div>
        {!documents.length && !showUpload && <p className="flex-1 rounded-md border border-dashed p-3 text-xs text-muted-foreground">No file uploaded</p>}
        {!locked && !showUpload && <Button type="button" variant="outline" size="sm" className="mt-auto self-start" onClick={()=>{setError('');setReplacement(null);setAdding(true);}}><Plus size={16}/> Add BOM</Button>}
        {showUpload && <div className="space-y-2">{replacement && <p className="text-sm font-medium">Replacing: {replacement.original_name}</p>}<div className="rounded-md border border-dashed p-3" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files[0])void preview(e.dataTransfer.files[0]);}}>
            <CloudUpload className="mx-auto mb-2 text-muted-foreground" size={22}/><label htmlFor="bom-review-file" className="mb-2 block text-center text-sm font-medium">{busy?'Parsing BOM...':'Choose file or drop here'}</label>
            <Input id="bom-review-file" ref={input} type="file" accept=".xlsx,.xls,.csv" disabled={busy||review||form.processing} onChange={e=>{if(e.target.files?.[0])void preview(e.target.files[0]);}}/><p className="mt-2 text-xs text-muted-foreground">XLSX, XLS, CSV · Max 10 MB</p>
        </div>
        {<Button type="button" variant="outline" size="sm" disabled={busy||review||form.processing} onClick={discard}>Cancel</Button>}</div>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        {form.recentlySuccessful && <p role="status" className="text-sm text-green-700 dark:text-green-400">BOM confirmed and uploaded successfully.</p>}
        <dialog ref={dialog} onCancel={e=>{e.preventDefault();discard();}} className="fixed inset-0 m-auto max-h-[90vh] w-[96vw] max-w-6xl overflow-auto rounded-xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50">
            <form onSubmit={confirm} className="space-y-4 p-4 md:p-6">
                <header><h2 className="text-xl font-semibold">Review BOM Materials</h2><p className="break-all text-sm text-muted-foreground">{file?.name} · {rows.length} items</p><p className="mt-1 text-xs text-muted-foreground">{replacement ? `Replacing ${replacement.original_name}. The previous revision is retained.` : 'Nothing is permanently saved until you confirm.'}</p></header>
                <ValidationControls projectId={projectId} rows={rows} setRows={setRows} disabled={form.processing}/>{invalidCount > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{invalidCount} rows contain invalid required fields.</p>}
                <div className="flex gap-2"><Input placeholder="Search materials..." value={search} onChange={e=>setSearch(e.target.value)}/><Button type="button" variant="outline" disabled={form.processing||rows.length>=5000} onClick={()=>{setSearch('');setRows(old=>[...old,{key:nextKey.current++,material_code:'',description:'',quantity:'1',unit:'',source_row:0}]);}}>Add Item</Button></div>
                <div className="max-h-[48vh] overflow-auto rounded-md border"><table className="w-full min-w-[720px] text-left text-xs"><thead className="sticky top-0 bg-muted"><tr>{['Row','E-CODE','Description','QTY','UNIT','Validation','Action'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody className="divide-y">{visible.map(r=><tr key={r.key} className={invalid(r)?'bg-amber-500/10':''}><td className="p-2">{r.source_row||'New'}</td>{(['material_code','description','quantity','unit'] as const).map(field=><td key={field} className={`p-1 ${field==='description'?'w-[45%]':field==='quantity'||field==='unit'?'w-24':'w-40'}`}><Input aria-label={`${field} row ${r.source_row||r.key}`} value={r[field]} readOnly={field==='unit' && masterLocked(r)} disabled={form.processing} onChange={e=>update(r.key,field,e.target.value)} className="h-8 text-xs"/></td>)}<td className="p-2"><ValidationCell row={r} disabled={form.processing} onChange={patch=>setRows(old=>old.map(x=>x.key===r.key?{...x,...patch,validation_status:undefined,code_verified:false,is_verified:false,requires_review:undefined,description_mismatch:false,unit_mismatch:false,master_description:null,master_unit:null,warnings:[]}:x))}/></td><td className="p-1"><Button type="button" variant="ghost" size="sm" disabled={form.processing} onClick={()=>setRows(old=>old.filter(x=>x.key!==r.key))}>Remove</Button></td></tr>)}</tbody></table></div>
                <p className="text-xs text-muted-foreground">Highlighted rows require correction. Missing E-CODEs and Manual PR are allowed; GEMI validation is repeated on save.</p>
                <label htmlFor="review-remarks" className="text-sm font-medium">Remarks (Optional)</label><textarea id="review-remarks" className="w-full rounded-md border bg-background p-2 text-sm" rows={2} maxLength={2000} value={form.data.remarks} disabled={form.processing} onChange={e=>form.setData('remarks',e.target.value)}/>
                {Object.entries(form.errors).map(([key,value])=><p key={key} role="alert" className="text-xs text-red-700 dark:text-red-400">{key}: {String(value)}</p>)}
                <footer className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={form.processing} onClick={discard}>Cancel</Button><Button type="submit" loading={form.processing} disabled={form.processing||!rows.length||invalidCount>0||rows.length>5000}>{form.processing?'Uploading...':replacement?'Confirm Replacement':'Confirm & Upload BOM'}</Button></footer>
            </form>
        </dialog>
    </SectionCard>;
}


function FilePreview({projectId, file, open, onClose}: {projectId:number; file:Document; open:boolean; onClose:()=>void}) {
    const {role} = useContext(DocumentContext);
    const dialog = useRef<HTMLDialogElement>(null);
    const url = `/${role}/projects/${projectId}/documents/${file.id}/preview`;
    const image = /\.(png|jpe?g)$/i.test(file.original_name);
    const [expanded, setExpanded] = useState(false);
    useEffect(() => {
        const el = dialog.current;
        if (open && el && !el.open) el.showModal();
        if (!open && el?.open) el.close();
    }, [open]);
    return <dialog ref={dialog} aria-label="Document preview" onClose={()=>{setExpanded(false);onClose();}} className={`fixed inset-0 m-auto ${expanded?'h-[100dvh] w-screen rounded-none':'h-[94dvh] w-[96vw] rounded-xl'} max-h-none max-w-none overflow-hidden border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/60`}>
        {open && <div className="flex h-full min-h-0 flex-col">
            <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
                <FileText size={22} className="shrink-0 text-muted-foreground"/>
                <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold" title={file.original_name}>{file.original_name}</h2><p className="text-xs text-muted-foreground">{image?'Image':'PDF Document'} · Revision {file.revision ?? 1}</p></div>
                <Button variant="outline" size="sm" asChild><a href={`/${role}/projects/${projectId}/documents/${file.id}/download`}><Download size={16}/><span className="hidden sm:inline">Download</span></a></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={expanded?'Restore viewer':'Expand viewer'} onClick={()=>setExpanded(v=>!v)}>{expanded?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Close preview" onClick={()=>dialog.current?.close()}><X size={20}/></Button>
            </header>
            <div className="min-h-0 flex-1 overflow-auto bg-zinc-200 dark:bg-zinc-900">
                {image ? <div className="flex min-h-full items-center justify-center p-4"><img src={url} alt={file.original_name} className="max-w-full object-contain"/></div> : <iframe src={url} title={file.original_name} className="block h-full w-full border-0"/>}
            </div>
        </div>}
    </dialog>;
}


export function isActive(file: Document) {
    return file.is_active !== false && !file.archived_at && !file.superseded_at;
}
export function documentStatus(file: Document) {
    return file.archived_at ? 'Archived' : file.superseded_at ? 'Superseded' : isActive(file) ? 'Active' : 'Inactive';
}

function DocumentActions({projectId,file,disabled,onReplace,onPreview}: {projectId:number;file:Document;disabled:boolean;onReplace:()=>void;onPreview?:()=>void}) {
    const {role, locked, onReview} = useContext(DocumentContext);
    const [mode,setMode] = useState<'details'|'materials'|'archive'|null>(null);
    const menu = useRef<HTMLDetailsElement>(null);
    const popup = useRef<HTMLDivElement>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [position, setPosition] = useState({top: 0, left: 0, maxHeight: 240});
    function placeMenu() {
        const rect = menu.current?.getBoundingClientRect();
        if (!rect) return;
        const below = window.innerHeight - rect.bottom - 12;
        const above = rect.top - 12;
        const height = Math.min(popup.current?.scrollHeight ?? 320, Math.max(0, Math.max(below, above)));
        const upward = below < height && above > below;
        setPosition({top: upward ? Math.max(8, rect.top - height - 4) : rect.bottom + 4, left: Math.max(8, Math.min(rect.right - 208, window.innerWidth - 216)), maxHeight: Math.max(0, upward ? above : below)});
    }
    useEffect(() => {
        if (!menuOpen) return;
        placeMenu();
        window.addEventListener('resize', placeMenu);
        window.addEventListener('scroll', placeMenu, true);
        return () => { window.removeEventListener('resize', placeMenu); window.removeEventListener('scroll', placeMenu, true); };
    }, [menuOpen]);
    const [previewOpen,setPreviewOpen] = useState(false);
    useEffect(() => {
        function outside(event: PointerEvent) {
            if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target) && !popup.current?.contains(event.target)) menu.current.open = false;
        }
        function escape(event: KeyboardEvent) {
            if (event.key === 'Escape' && menu.current?.open) {
                menu.current.open = false;
                menu.current.querySelector('summary')?.focus();
            }
        }
        function otherMenu(event: Event) {
            if (event.target !== menu.current && menu.current) menu.current.open = false;
        }
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        document.addEventListener('designer-document-menu-open', otherMenu);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
            document.removeEventListener('designer-document-menu-open', otherMenu);
        };
    }, []);
    const modal = useRef<HTMLDialogElement>(null);
    const key = useRef(0);
    const [rows,setRows] = useState<ReviewRow[]>([]);
    const [search,setSearch] = useState('');
    const form = useForm({title:file.title,remarks:file.remarks ?? '',archive_reason:'',items:'[]'});
    const url = `/${role}/projects/${projectId}/documents/${file.id}`;
    const bom = file.document_type === 'bom';
    useEffect(()=>{if(mode && !modal.current?.open) modal.current?.showModal(); else if(!mode && modal.current?.open) modal.current.close();},[mode]);
    function launch(action:'details'|'materials'|'archive') {
        if(menu.current) menu.current.open=false;
        form.clearErrors();
        form.setData({title:file.title,remarks:file.remarks ?? '',archive_reason:'',items:'[]'});
        setRows((file.bom_items ?? []).map(r=>({key:key.current++,material_code:r.material_code ?? '',description:r.description,quantity:formatQty(r.quantity),unit:r.unit,source_row:r.source_row})));
        setSearch('');setMode(action);
    }
    const invalid = rows.some(r=>(!!r.material_code.trim() && !r.validation_status) || !r.description.trim() || !r.unit.trim() || r.unit.trim().length>50 || r.material_code.trim().length>255 || !/^\d+(\.\d{1,4})?$/.test(r.quantity.trim()) || Number(r.quantity)<0.0001 || Number(r.quantity)>99999999999.9999);
    function submit(e:FormEvent<HTMLFormElement>) {
        e.preventDefault();if(form.processing)return;
        const options={preserveScroll:true,onSuccess:()=>setMode(null)};
        if(mode==='materials') {
            if(invalid || !rows.length || rows.length>5000)return;
            form.transform(data=>({remarks:data.remarks,items:JSON.stringify(rows.map(({material_code,description,quantity,unit,source_row})=>({material_code:material_code.trim()||null,description:description.trim(),quantity:quantity.trim(),unit:unit.trim(),source_row})))}));
            form.put(`${url}/materials`,options);
        } else if(mode==='details') {
            form.transform(data=>({title:data.title.trim(),remarks:data.remarks}));form.put(url,options);
        } else if(mode==='archive') {
            form.transform(data=>({archive_reason:data.archive_reason}));form.delete(url,options);
        }
    }
    const itemClass='flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-50';
    return <>
        <details ref={menu} onToggle={()=>{const open=!!menu.current?.open; if(open) {placeMenu(); menu.current?.dispatchEvent(new Event('designer-document-menu-open', {bubbles:true}));} setMenuOpen(open);}} className="relative shrink-0">
            <summary aria-label="Document actions" className="flex cursor-pointer list-none items-center rounded-md border p-2 hover:bg-accent"><MoreVertical size={16}/></summary>
            {menuOpen && createPortal(<div ref={popup} style={{position:"fixed", top:position.top, left:position.left, maxHeight:position.maxHeight, width:208, maxWidth:"calc(100vw - 16px)"}} className="z-[9999] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
                {bom ? <button type="button" className={itemClass} onClick={()=>{if(menu.current)menu.current.open=false;onPreview?.();}}><Eye size={14}/> Preview Materials</button> : <button type="button" className={itemClass} disabled={!/\.(pdf|png|jpe?g)$/i.test(file.original_name)} onClick={()=>{if(menu.current)menu.current.open=false;setPreviewOpen(true);}}><Eye size={14}/> Preview File</button>}
                {bom && <button type="button" className={itemClass} disabled={disabled || locked} onClick={()=>launch('materials')}><Pencil size={14}/> Edit Materials</button>}
                <button type="button" className={itemClass} disabled={disabled || locked} onClick={()=>launch('details')}><Pencil size={14}/> Edit Details</button>
                <button type="button" className={itemClass} disabled={disabled || locked} onClick={()=>{if(menu.current)menu.current.open=false;onReplace();}}><RefreshCw size={14}/> Reupload</button>
                {onReview && !locked && <><button type="button" className={itemClass} disabled={disabled || file.review_status === "verified"} onClick={()=>{if(menu.current)menu.current.open=false;onReview(file,"verified");}}>Verify</button><button type="button" className={itemClass} disabled={disabled} onClick={()=>{if(menu.current)menu.current.open=false;onReview(file,"returned");}}>Return for Correction</button></>}
                <a className={itemClass} href={`${url}/download`} onClick={()=>{if(menu.current)menu.current.open=false;}}><Download size={14}/> Download Original</a>
                <button type="button" className={`${itemClass} text-red-700 dark:text-red-400`} disabled={disabled || locked} onClick={()=>launch('archive')}><Archive size={14}/> Delete / Archive</button>
            </div>, document.body)}
        </details>
        {!bom && <FilePreview projectId={projectId} file={file} open={previewOpen} onClose={()=>setPreviewOpen(false)}/>}
        <dialog ref={modal} onCancel={e=>{e.preventDefault();if(!form.processing)setMode(null);}} className={`fixed inset-0 m-auto max-h-[90vh] w-[96vw] ${mode==='materials'?'max-w-6xl':'max-w-lg'} overflow-auto rounded-xl border bg-background p-5 text-foreground shadow-xl backdrop:bg-black/50`}>
            <form onSubmit={submit} className="space-y-4">
                <header><h2 className="text-lg font-semibold">{mode==='materials'?'Edit BOM Materials':mode==='archive'?'Delete / Archive':'Edit Document Details'}</h2><p className="break-all text-xs text-muted-foreground">{file.original_name}</p></header>
                {mode==='details' && <><label className="block text-sm">Title<Input required maxLength={255} value={form.data.title} disabled={form.processing} onChange={e=>form.setData('title',e.target.value)}/></label></>}
                {mode==='materials' && <>
                    <ValidationControls projectId={projectId} rows={rows} setRows={setRows} disabled={form.processing}/><p className="text-sm text-muted-foreground">Saving creates a new revision. The original attachment and previous material records are retained.</p>
                    <div className="flex gap-2"><Input placeholder="Search materials" value={search} onChange={e=>setSearch(e.target.value)}/><Button type="button" variant="outline" disabled={form.processing||rows.length>=5000} onClick={()=>{setSearch('');setRows(old=>[...old,{key:key.current++,material_code:'',description:'',quantity:'1',unit:'',source_row:0}]);}}>Add Item</Button></div>
                    <div className="max-h-[48vh] overflow-auto rounded border"><table className="w-full min-w-[720px] text-xs"><thead className="sticky top-0 bg-muted"><tr>{['E-CODE','Description','QTY','UNIT','Validation','Action'].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody className="divide-y">{rows.filter(r=>`${r.material_code} ${r.description} ${r.unit}`.toLowerCase().includes(search.toLowerCase())).map(r=><tr key={r.key}>{(['material_code','description','quantity','unit'] as const).map(field=><td key={field} className={`p-1 ${field==='description'?'w-[45%]':'w-28'}`}><Input aria-label={field} className="h-8 text-xs" disabled={form.processing} readOnly={field==='unit' && masterLocked(r)} value={r[field]} onChange={e=>setRows(old=>old.map(x=>x.key===r.key?editRow(x,field,e.target.value):x))}/></td>)}<td className="p-2"><ValidationCell row={r} disabled={form.processing} onChange={patch=>setRows(old=>old.map(x=>x.key===r.key?{...x,...patch,validation_status:undefined,code_verified:false,is_verified:false,requires_review:undefined,description_mismatch:false,unit_mismatch:false,master_description:null,master_unit:null,warnings:[]}:x))}/></td><td><Button type="button" variant="ghost" size="sm" disabled={form.processing} onClick={()=>setRows(old=>old.filter(x=>x.key!==r.key))}>Remove</Button></td></tr>)}</tbody></table></div>
                    <p className="text-xs text-muted-foreground">{rows.length} materials. {invalid?'Correct missing descriptions, units or invalid quantities before saving.':''} GEMI validation is repeated on save.</p>
                </>}
                {(mode==='details'||mode==='materials') && <label className="block text-sm">Remarks<textarea className="mt-1 w-full rounded border bg-background p-2" maxLength={2000} value={form.data.remarks} disabled={form.processing} onChange={e=>form.setData('remarks',e.target.value)}/></label>}
                {mode==='archive' && <><p className="text-sm">Remove this document from active use? Its original file and records will remain in Document History.</p><label className="block text-sm">Reason (optional)<textarea className="mt-1 w-full rounded border bg-background p-2" maxLength={2000} value={form.data.archive_reason} disabled={form.processing} onChange={e=>form.setData('archive_reason',e.target.value)}/></label></>}
                {Object.entries(form.errors).map(([field,error])=><p key={field} role="alert" className="text-xs text-red-700 dark:text-red-400">{field}: {String(error)}</p>)}
                <footer className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={form.processing} onClick={()=>setMode(null)}>Cancel</Button><Button type="submit" loading={form.processing} variant={mode==='archive'?'destructive':'default'} disabled={form.processing||(mode==='materials'&&(invalid||!rows.length||rows.length>5000))||(mode==='details'&&!form.data.title.trim())}>{form.processing?'Saving...':mode==='archive'?'Delete / Archive':mode==='materials'?'Save New Revision':'Save Changes'}</Button></footer>
            </form>
        </dialog>
    </>;
}


function ValidationCell({row,disabled,onChange}:{row:ReviewRow;disabled:boolean;onChange:(patch:Partial<ReviewRow>)=>void}) {
    const status = row.validation_status ?? 'not_checked';
    const labels:Record<string,string> = {verified:'Verified',manual_pr:'Manual PR',missing_code:'Missing E-CODE',unknown_code:'Unknown E-CODE',inactive:'Inactive',needs_review:'Needs Review',unit_mismatch:'Unit Review',description_mismatch:'Description Review',pending_master:'Pending Master List',invalid_data:'Invalid Data',not_checked:'Revalidate'};
    return <div className="min-w-[160px] space-y-1 text-xs">
        <p className={status==='verified'?'font-medium text-emerald-700 dark:text-emerald-400':status==='manual_pr'?'text-muted-foreground':'font-medium text-amber-700 dark:text-amber-400'}>{labels[status] ?? status}</p>
        {row.code_verified && status !== 'verified' && <p className="text-emerald-700 dark:text-emerald-400">Code matched</p>}
        {row.warnings?.map(w=><p key={w} className="text-muted-foreground">{w}</p>)}
        {row.master_description && row.description_mismatch && <><p>GEMI: {row.master_description}</p><Button type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>onChange({description:row.master_description!})}>Use GEMI description</Button></>}
        {row.master_unit && row.unit_mismatch && <><p>GEMI unit: {row.master_unit}</p><p className="text-muted-foreground">Check quantity conversion before changing units.</p><Button type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>{if(window.confirm(`Use ${row.master_unit} for this quantity? Confirm the quantity is expressed in that unit; no conversion is performed.`)) onChange({unit:row.master_unit!});}}>Use GEMI unit</Button></>}
    </div>;
}

function ValidationControls({projectId,rows,setRows,disabled}:{projectId:number;rows:ReviewRow[];setRows:Dispatch<SetStateAction<ReviewRow[]>>;disabled:boolean}) {
    const {role} = useContext(DocumentContext);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const pending = rows.some(r => !r.validation_status && !!r.material_code.trim());
    useEffect(() => {
        if (disabled || busy || error || !pending) return;
        const timer = window.setTimeout(() => void revalidate(), 450);
        return () => window.clearTimeout(timer);
    }, [rows, disabled, busy, error, pending]);
    async function revalidate(){
        setBusy(true);setError('');
        const snapshot=rows;
        try {
            const token=document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
            const cookie=document.cookie.split('; ').find(c=>c.startsWith('XSRF-TOKEN='));
            const headers:Record<string,string>={'Accept':'application/json','Content-Type':'application/json','X-Requested-With':'XMLHttpRequest'};
            if(cookie) headers['X-XSRF-TOKEN']=decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)); else if(token) headers['X-CSRF-TOKEN']=token;
            const response=await fetch(`/${role}/projects/${projectId}/bom/validate`,{method:'POST',headers,credentials:'same-origin',body:JSON.stringify({items:snapshot.map(({material_code,description,quantity,unit,source_row})=>({material_code,description,quantity,unit,source_row}))})});
            const result=await response.json();
            if(!response.ok || !Array.isArray(result.items) || result.items.length!==snapshot.length) throw new Error(result.message || 'Validation failed.');
            const matches=new Map(snapshot.map((r,i)=>[r.key,{original:r,result:result.items[i]}]));
            setRows(old=>old.map(r=>{const m=matches.get(r.key);return m && m.original===r?{...r,...m.result,key:r.key,material_code:String(m.result.material_code??''),quantity:formatQty(r.quantity)}:r;}));
        } catch(e){setError(e instanceof Error?e.message:'Validation failed.');} finally{setBusy(false);}
    }
    const counts = [
        ['Total Materials', rows.length, 'text-foreground'],
        ['Fully Verified', rows.filter(r => r.validation_status === 'verified').length, 'text-emerald-700 dark:text-emerald-400'],
        ['Code Matched', rows.filter(r => r.code_verified === true || r.validation_status === 'verified').length, 'text-emerald-700 dark:text-emerald-400'],
        ['Pending Master List', rows.filter(r => r.validation_status === 'pending_master').length, 'text-amber-700 dark:text-amber-400'],
        ['Requires Review', rows.filter(r => !!r.validation_status && !['verified','manual_pr','pending_master','not_checked'].includes(r.validation_status)).length, 'text-amber-700 dark:text-amber-400'],
        ['Manual PR', rows.filter(r => r.validation_status === 'manual_pr').length, 'text-muted-foreground'],
    ] as const;
    const unchecked = rows.filter(r => !r.validation_status || r.validation_status === 'not_checked').length;
    return <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {counts.map(([label,count,color]) => <StatCard key={label} title={label} value={<span className={color}>{count}</span>} className="gap-2 p-3"/>)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{unchecked} unchecked. Code Matched includes Fully Verified; Pending Master List is counted separately from Requires Review.</p>
            <Button type="button" variant="outline" size="sm" disabled={disabled||busy||!rows.length||rows.length>5000} onClick={()=>void revalidate()}><RefreshCw size={14} className={busy?'animate-spin':''}/>{busy?'Validating...':'Revalidate Materials'}</Button>
        </div>
        {error&&<p role="alert" className="text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>;
}

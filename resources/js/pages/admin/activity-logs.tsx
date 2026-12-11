import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    Activity,
    CalendarDays,
    LogIn,
    History,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { SectionCard } from '@/components/shared/section-card';
import { DataTable, type DataTableColumn } from '@/components/shared/data-table';
import { TableToolbar } from '@/components/shared/table-toolbar';
import { StatusBadge, type StatusTone } from '@/components/shared/status-badge';

type ActivityLog = {
    id: number;
    user_id: number | null;
    user_name: string | null;
    username: string | null;
    role: string | null;
    action: string;
    module: string;
    description: string;
    ip_address: string | null;
    created_at: string;
};

type PageProps = {
    logs: ActivityLog[];
    stats: {
        totalActivities: number;
        todayActivities: number;
        loginEvents: number;
    };
};

const roleLabels: Record<string, string> = {
    system_admin: 'System Admin',
    designer: 'Designer',
    project_planner: 'Planner / Manager',
    foreman: 'Foreman / Leadman',
    worker: 'Worker',
    warehouseman: 'Warehouseman',
};

const actionTones: Record<string, StatusTone> = {
    login: 'success', logout: 'neutral', create: 'success',
    update: 'info', delete: 'danger',
};

const inputClass = 'h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring/50';

export default function ActivityLogs() {
    const { logs = [], stats } =
        usePage<PageProps>().props;

    const [search, setSearch] = useState('');
    const [action, setAction] = useState('all');
    const [module, setModule] = useState('all');
    const [role, setRole] = useState('all');
    const [page, setPage] = useState(1);
    const [refreshing, setRefreshing] = useState(false);

    const pageSize = 15;

    const modules = [
        ...new Set(logs.map((log) => log.module)),
    ].sort();

    const filteredLogs = logs.filter((log) => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            log.user_name ?? '',
            log.username ?? '',
            log.description,
            log.action,
            log.module,
            log.ip_address ?? '',
            roleLabels[log.role ?? ''] ?? '',
        ].some((value) =>
            value.toLowerCase().includes(query),
        );

        return (
            matchesSearch &&
            (action === 'all' || log.action === action) &&
            (module === 'all' || log.module === module) &&
            (role === 'all' || log.role === role)
        );
    });

    const totalPages = Math.max(
        1,
        Math.ceil(filteredLogs.length / pageSize),
    );

    const currentPage = Math.min(page, totalPages);
    const startIndex = (currentPage - 1) * pageSize;

    const visibleLogs = filteredLogs.slice(
        startIndex,
        startIndex + pageSize,
    );

    const statistics = [
        {
            title: 'Total Activities',
            value: stats?.totalActivities ?? '—',
            description: 'All recorded system events',
            icon: Activity,
        },
        {
            title: "Today's Activities",
            value: stats?.todayActivities ?? '—',
            description: 'Events recorded today',
            icon: CalendarDays,
        },
        {
            title: 'Login Events',
            value: stats?.loginEvents ?? '—',
            description: 'Successful authentication events',
            icon: LogIn,
        },
    ];

    function refreshLogs() {
        router.reload({
            only: ['logs', 'stats'],
            onStart: () => setRefreshing(true),
            onFinish: () => setRefreshing(false),
        });
    }

    function clearFilters() {
        setSearch('');
        setAction('all');
        setModule('all');
        setRole('all');
        setPage(1);
    }

    function formatDate(value: string) {
        return new Date(value).toLocaleDateString('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'Asia/Manila',
        });
    }

    function formatTime(value: string) {
        return new Date(value).toLocaleTimeString('en-PH', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
            timeZone: 'Asia/Manila',
        });
    }

    const hasFilters =
        search !== '' ||
        action !== 'all' ||
        module !== 'all' ||
        role !== 'all';

    const actions = [...new Set(['login', 'logout', 'create', 'update', 'delete', ...logs.map(log => log.action)])];
    const columns: DataTableColumn<ActivityLog>[] = [
        { key: 'date', header: 'Date & Time', className: 'whitespace-nowrap', cell: log => (
            <div><p className="font-medium">{formatDate(log.created_at)}</p><p className="text-[11px] text-muted-foreground">{formatTime(log.created_at)}</p></div>
        ) },
        { key: 'user', header: 'Performed By', className: 'whitespace-nowrap', cell: log => (
            <div><p className="font-semibold">{log.user_name ?? 'System'}</p><p className="text-[11px] text-muted-foreground">{log.username ? `@${log.username}` : '—'}</p></div>
        ) },
        { key: 'role', header: 'Role', className: 'whitespace-nowrap', cell: log => roleLabels[log.role ?? ''] ?? log.role ?? '—' },
        { key: 'action', header: 'Action', cell: log => <StatusBadge status={log.action} tone={actionTones[log.action] ?? 'neutral'} /> },
        { key: 'module', header: 'Module', className: 'whitespace-nowrap', cell: log => log.module },
        { key: 'description', header: 'Description', className: 'min-w-[250px] break-words leading-relaxed', cell: log => log.description },
        { key: 'ip', header: 'IP Address', className: 'whitespace-nowrap font-mono text-[11px] text-muted-foreground', cell: log => log.ip_address ?? '—' },
    ];

    return (
        <>
            <Head title="Activity Logs" />
            <PageContainer>
                <PageHeader eyebrow="Administration" title="Activity Logs" description="Monitor user activities and system changes." actions={
                    <Button type="button" variant="outline" disabled={refreshing} onClick={refreshLogs}>
                        <RefreshCw className={refreshing ? 'animate-spin' : ''} />
                        {refreshing ? 'Refreshing...' : 'Refresh'}
                    </Button>
                } />
                <div className="grid gap-4 sm:grid-cols-3">
                    {statistics.map(stat => <StatCard key={stat.title} {...stat} />)}
                </div>
                <SectionCard title="System Activity" description="Audit trail of recorded system events." actions={<Badge variant="outline">Read Only</Badge>} noPadding>
                    <TableToolbar search={search} onSearchChange={value => { setSearch(value); setPage(1); }} searchPlaceholder="Search user or activity..." filters={
                        <>
                            <select aria-label="Filter by action" value={action} onChange={e => { setAction(e.target.value); setPage(1); }} className={inputClass}>
                                <option value="all">All Actions</option>
                                {actions.map(item => <option key={item} value={item}>{item.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())}</option>)}
                            </select>
                            <select aria-label="Filter by role" value={role} onChange={e => { setRole(e.target.value); setPage(1); }} className={inputClass}>
                                <option value="all">All Roles</option>
                                {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                            <select aria-label="Filter by module" value={module} onChange={e => { setModule(e.target.value); setPage(1); }} className={inputClass}>
                                <option value="all">All Modules</option>
                                {modules.map(item => <option key={item} value={item}>{item}</option>)}
                            </select>
                            {hasFilters && <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><X /> Clear Filters</Button>}
                        </>
                    } />
                    <DataTable columns={columns} data={visibleLogs} rowKey={log => log.id} emptyMessage="No activity records found" emptyDescription={hasFilters ? 'Try changing your search or filters.' : 'Recorded system events will appear here.'} />
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3">
                        <p className="text-xs text-muted-foreground">Showing {filteredLogs.length ? startIndex + 1 : 0} – {Math.min(startIndex + pageSize, filteredLogs.length)} of {filteredLogs.length} records</p>
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Previous page"><ChevronLeft /> Previous</Button>
                            <span className="text-xs text-muted-foreground tabular-nums">{currentPage} / {totalPages}</span>
                            <Button type="button" variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} aria-label="Next page">Next <ChevronRight /></Button>
                        </div>
                    </div>
                </SectionCard>
                <div className="flex items-start gap-2 text-[11px] text-muted-foreground">
                    <History className="size-4 shrink-0" />
                    <p>Activity records are read-only through this interface. Displaying up to the latest 500 records. All displayed timestamps use Philippine time.</p>
                </div>
                <footer className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} Motolite Energy Solutions &bull; System Administration</footer>
            </PageContainer>
        </>
    );
}

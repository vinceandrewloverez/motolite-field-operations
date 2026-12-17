import { Link, usePage } from '@inertiajs/react';
import {
    LayoutGrid, Users, Warehouse, History, FolderKanban, FileText,
    ClipboardList, Package, Truck, QrCode, CloudSun,
    ClipboardCheck, PackageCheck, Database, MapPin, Settings,
    Sun, Moon, ShieldCheck, PencilRuler, HardHat,
    UserRound, ChevronUp, LogOut, Palette,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/hooks/use-appearance';
import { Sidebar, SidebarContent, useSidebar } from '@/components/ui/sidebar';
import type { NavItem } from '@/types';

type UserRole = 'system_admin' | 'designer' | 'project_planner' | 'foreman' | 'worker' | 'warehouseman';
type PageProps = { auth: { user: { id: number; name: string; username: string; role: UserRole } } };

const dashboardRoutes: Record<UserRole, string> = {
    system_admin: '/admin/dashboard', designer: '/designer/dashboard',
    project_planner: '/planner/dashboard', foreman: '/foreman/dashboard',
    worker: '/worker/dashboard', warehouseman: '/warehouseman/dashboard',
};

const roleNavigation: Record<UserRole, NavItem[]> = {
    system_admin: [
        { title: 'Dashboard', href: '/admin/dashboard', icon: LayoutGrid },
        { title: 'User Management', href: '/admin/users', icon: Users },
        { title: 'Activity Logs', href: '/admin/activity-logs', icon: History },
    ],
    designer: [
        { title: 'Dashboard', href: '/designer/dashboard', icon: LayoutGrid },
        { title: 'Projects', href: '/designer/projects', icon: FolderKanban },
        { title: 'Plans & Drawings', href: '/designer/plans-drawings', icon: FileText },
        { title: 'Bill of Materials', href: '/designer/bill-of-materials', icon: ClipboardList },
    ],
    project_planner: [
        { title: 'Dashboard', href: '/planner/dashboard', icon: LayoutGrid },
        { title: 'Projects', href: '/planner/projects', icon: FolderKanban },
        { title: 'Workers', href: '/planner/workers', icon: Users },
        { title: 'Deployment', href: '/planner/deployment', icon: Truck },
        { title: 'Material Requisitions', href: '/planner/material-requisitions', icon: Package },
        { title: 'Toolbox Talk', href: '/planner/toolbox-talk', icon: ClipboardList },
        { title: 'Service Reports', href: '/planner/service-reports', icon: FileText },
        { title: 'Site Acceptance', href: '/planner/site-acceptance', icon: ClipboardCheck },
        { title: 'Warehouse Inventory', href: '/warehouse-inventory', icon: Warehouse },
    ],
    foreman: [
        { title: 'Dashboard', href: '/foreman/dashboard', icon: LayoutGrid },
        { title: 'Assigned Projects', href: '/foreman/projects', icon: FolderKanban },
        { title: 'Toolbox Talk', href: '/foreman/toolbox-talk', icon: ClipboardList },
        { title: 'Service Reports', href: '/foreman/service-reports', icon: FileText },
        { title: 'Weather Logs', href: '/foreman/weather-logs', icon: CloudSun },
        { title: 'Site Acceptance', href: '/foreman/site-acceptance', icon: ClipboardCheck },
    ],
    worker: [
        { title: 'Dashboard', href: '/worker/dashboard', icon: LayoutGrid },
        { title: 'Assigned Site', href: '/worker/assigned-site', icon: MapPin },
        { title: 'QR Attendance', href: '/worker/attendance', icon: QrCode },
        { title: 'Attendance History', href: '/worker/attendance-history', icon: History },
    ],
    warehouseman: [
        { title: 'Dashboard', href: '/warehouseman/dashboard', icon: LayoutGrid },
        { title: 'Material Requisitions', href: '/warehouseman/requisitions', icon: ClipboardList },
        { title: 'Inventory', href: '/warehouseman/inventory', icon: Package },
        { title: 'Material Allocations', href: '/warehouseman/allocations', icon: PackageCheck },
        { title: 'Stock Movements', href: '/warehouseman/stock-movements', icon: History },
        { title: 'Material Master', href: '/warehouseman/materials', icon: Database },
    ],
};
const roleLabels: Record<UserRole, string> = {
    system_admin: 'System Admin', designer: 'Designer', project_planner: 'Planner / Manager',
    foreman: 'Foreman / Leadman', worker: 'Worker', warehouseman: 'Warehouseman',
};
const roleIcons = { system_admin: ShieldCheck, designer: PencilRuler, project_planner: FolderKanban, foreman: HardHat, worker: Users, warehouseman: Warehouse };

function ThemeToggle({ vertical = false }: { vertical?: boolean }) {
    const { appearance, updateAppearance } = useAppearance();
    return (
        <div role="group" aria-label="Appearance" className={`flex shrink-0 gap-0.5 rounded-full border border-sidebar-border p-0.5 ${vertical ? 'flex-col' : 'items-center'}`}>
            {(['light', 'dark'] as const).map(mode => {
                const Icon = mode === 'light' ? Sun : Moon;
                const active = appearance === mode;
                return <button key={mode} type="button" title={`${mode === 'light' ? 'Light' : 'Dark'} mode`} aria-label={`${mode} mode`} aria-pressed={active} onClick={() => updateAppearance(mode)} className={`flex size-7 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? 'bg-[#C81020] text-white' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground'}`}><Icon className="size-4" /></button>;
            })}
        </div>
    );
}

function AccountCard({ name, collapsed }: { name: string; collapsed: boolean }) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
    const avatar = <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#C81020] text-xs font-semibold text-white">{initials}</span>;
    return (
        <DropdownMenu>
            {collapsed ? (
                <DropdownMenuTrigger asChild><button type="button" title="Settings" aria-label={`Settings: ${name}`} className="rounded-full focus-visible:ring-2 focus-visible:ring-ring">{avatar}</button></DropdownMenuTrigger>
            ) : (
                <div className="rounded-xl border border-sidebar-border bg-muted/30 p-2">
                    <div className="flex flex-wrap items-center gap-2 px-1 py-1.5">
                        {avatar}
                        <div className="min-w-[60px] flex-1"><p title={name} className="truncate text-sm font-semibold">{name}</p><p className="text-xs text-muted-foreground">My account</p></div>
                        <ThemeToggle />
                    </div>
                    <div className="my-2 border-t border-sidebar-border" />
                    <DropdownMenuTrigger asChild><button type="button" className="flex w-full items-center gap-2 rounded-full bg-sidebar-accent px-3 py-2 text-left text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><Settings className="size-4 shrink-0" /><span className="flex-1">Settings</span><ChevronUp className="size-4" /></button></DropdownMenuTrigger>
                </div>
            )}
            <DropdownMenuContent side={collapsed ? 'right' : 'top'} align="end" sideOffset={8} className="min-w-48">
                <DropdownMenuItem asChild><Link href="/settings/profile"><UserRound className="size-4" /> Profile</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/settings/security"><ShieldCheck className="size-4" /> Security</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href="/logout" method="post" as="button" className="w-full text-red-600 dark:text-red-400"><LogOut className="size-4" /> Log out</Link></DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function AppSidebar() {
    const { props: { auth }, url } = usePage<PageProps>();
    const { state, isMobile } = useSidebar();
    const role = auth.user.role;
    const items = roleNavigation[role] ?? [];
    const dashboardUrl = dashboardRoutes[role] ?? '/dashboard';
    const RoleIcon = roleIcons[role] ?? LayoutGrid;
    const collapsed = !isMobile && state === 'collapsed';
    const path = url.split('?')[0];
    const isActive = (href: string) => {
        if (href === '/planner/toolbox-talk' || href === '/foreman/toolbox-talk') {
            return path === href || path.startsWith(`${href}/`) || path === '/toolbox-talk' || path.startsWith('/toolbox-talk/');
        }
        return path === href || path.startsWith(`${href}/`);
    };
    const railClass = (active = false) => `flex size-10 shrink-0 items-center justify-center rounded-full transition-colors ${active ? 'bg-[#C81020] text-white' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground'}`;

    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarContent className="min-h-0 overflow-hidden p-0">
                <div className="flex min-h-0 flex-1">
                    {collapsed && (
                    <aside className="flex w-16 shrink-0 flex-col items-center bg-sidebar py-4">
                        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-y-auto">
                            {collapsed && items.map(item => {
                                const Icon = item.icon;
                                return <Link key={item.title} href={item.href} prefetch title={item.title} aria-label={item.title} className={railClass(isActive(String(item.href)))}>{Icon && <Icon className="size-5" />}</Link>;
                            })}
                        </div>
                        {collapsed && <div className="mt-3 flex shrink-0 flex-col items-center gap-3">
                            <div className="w-8 border-t border-sidebar-border" />
                            <ThemeToggle vertical />
                            <AccountCard name={auth.user.name} collapsed />
                        </div>}
                    </aside>
                    )}
                    {!collapsed && <div className="flex min-w-0 flex-1 flex-col bg-sidebar">
                        <div className="px-4 pb-5 pt-6"><Link href={dashboardUrl} prefetch className="block"><AppLogo /></Link></div>
                        <div className="px-3 pb-5">
                            <div className="flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-2.5">
                                <RoleIcon className="size-4 shrink-0 text-[#C81020] dark:text-red-400" />
                                <span className="truncate text-xs font-semibold">{roleLabels[role]}</span>
                            </div>
                        </div>
                        <nav aria-label="Workspace navigation" className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3">
                            {items.map(item => {
                                const active = isActive(String(item.href));
                                const Icon = item.icon;
                                return <Link key={item.title} href={item.href} prefetch aria-current={active ? 'page' : undefined} className={`flex min-h-10 shrink-0 items-center gap-3 rounded-full px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-[#C81020] text-white shadow-sm' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground'}`}>
                                    {Icon && <Icon className="size-[18px] shrink-0" />}<span className="min-w-0 leading-snug">{item.title}</span>
                                </Link>;
                            })}
                        </nav>
                        <div className="shrink-0 border-t border-sidebar-border p-3"><AccountCard name={auth.user.name} collapsed={false} /></div>
                    </div>}
                </div>
            </SidebarContent>
        </Sidebar>
    );
}

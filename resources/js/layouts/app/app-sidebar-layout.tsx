
import { AppContent } from '@/components/app-content';
import { AppShell } from '@/components/app-shell';
import { AppSidebar } from '@/components/app-sidebar';
import { AppSidebarHeader } from '@/components/app-sidebar-header';
import GlobalLoader from '@/components/global-loader';
import type { AppLayoutProps } from '@/types';

export default function AppSidebarLayout({
    children,
    breadcrumbs = [],
}: AppLayoutProps) {
    return (
        <AppShell variant="sidebar">
            <GlobalLoader />

            <AppSidebar />

            <AppContent
                variant="sidebar"
                className="min-w-0 overflow-x-clip"
            >
                <AppSidebarHeader
                    breadcrumbs={breadcrumbs}
                />

                {children}
            </AppContent>
        </AppShell>
    );
}
    
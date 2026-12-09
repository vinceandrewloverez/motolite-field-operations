
import { Breadcrumbs } from '@/components/breadcrumbs';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    return (
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border/50 px-6 transition-[width,height] duration-200 ease-linear md:px-4">
            <SidebarTrigger className="size-8 shrink-0" />

            <Separator
                orientation="vertical"
                className="!h-5"
            />

            <Breadcrumbs breadcrumbs={breadcrumbs} />
        </header>
    );
}

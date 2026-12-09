import { Link } from '@inertiajs/react';
import type { PropsWithChildren } from 'react';
import {
    UserRound,
    ShieldCheck,
    ChevronRight,
} from 'lucide-react';

import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn, toUrl } from '@/lib/utils';

import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';

// ==========================================
// SETTINGS NAVIGATION
// ==========================================

const sidebarNavItems = [
    {
        title: 'Profile',
        description: 'Personal information',
        href: edit(),
        icon: UserRound,
    },
    {
        title: 'Security',
        description: 'Password and account protection',
        href: editSecurity(),
        icon: ShieldCheck,
    },
];

// ==========================================
// SETTINGS LAYOUT
// ==========================================

export default function SettingsLayout({
    children,
}: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();

    return (
        <div className="w-full px-4 py-5 md:px-6">

            {/* PAGE HEADER */}

            <div className="mb-5 space-y-1">
                <h1 className="text-2xl font-bold tracking-tight">
                    Settings
                </h1>

                <p className="text-sm text-muted-foreground">
                    Manage your personal information and account security.
                </p>
            </div>

            {/* SETTINGS WORKSPACE */}

            <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">

                {/* SETTINGS NAVIGATION */}

                <aside className="rounded-2xl border border-border bg-card p-3">

                    <nav
                        aria-label="Settings"
                        className="flex flex-col gap-1.5"
                    >
                        {sidebarNavItems.map((item) => {
                            const active =
                                isCurrentOrParentUrl(item.href);

                            const Icon = item.icon;

                            return (
                                <Link
                                    key={toUrl(item.href)}
                                    href={item.href}
                                    prefetch
                                    aria-current={
                                        active ? 'page' : undefined
                                    }
                                    className={cn(
                                        'group flex items-center gap-3 rounded-xl px-3 py-3 transition-colors duration-200',
                                        active
                                            ? 'bg-[#C81020] text-white'
                                            : 'text-foreground hover:bg-muted',
                                    )}
                                >

                                    {/* NAVIGATION ICON */}

                                    <div
                                        className={cn(
                                            'flex size-9 shrink-0 items-center justify-center rounded-lg',
                                            active
                                                ? 'bg-white/15'
                                                : 'bg-muted text-muted-foreground',
                                        )}
                                    >
                                        <Icon className="size-[18px]" />
                                    </div>

                                    {/* NAVIGATION LABEL */}

                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold">
                                            {item.title}
                                        </p>

                                        <p
                                            className={cn(
                                                'mt-0.5 text-[11px] leading-relaxed',
                                                active
                                                    ? 'text-white/75'
                                                    : 'text-muted-foreground',
                                            )}
                                        >
                                            {item.description}
                                        </p>
                                    </div>

                                    {/* NAVIGATION INDICATOR */}

                                    <ChevronRight
                                        className={cn(
                                            'size-4 shrink-0',
                                            active
                                                ? 'text-white'
                                                : 'text-muted-foreground/50',
                                        )}
                                    />

                                </Link>
                            );
                        })}
                    </nav>

                </aside>

                {/* SETTINGS CONTENT */}

                <main className="min-w-0">
                    <section className="w-full max-w-4xl space-y-4">
                        {children}
                    </section>
                </main>

            </div>
        </div>
    );
}
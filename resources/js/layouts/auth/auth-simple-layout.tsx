import { Link } from '@inertiajs/react';

import AppLogo from '@/components/app-logo';
import { Card } from '@/components/ui/card';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="flex min-h-svh flex-col items-center justify-center bg-background p-4 md:p-8">
            <div className="w-full max-w-md space-y-5">

                <Card className="gap-0 overflow-hidden rounded-xl p-0 shadow-sm">

                    {/* Branding */}
                    <div className="flex flex-col items-center gap-3 border-b border-border px-6 py-6">
                        <Link
                            href={home()}
                            className="block w-52"
                            aria-label="Motolite home"
                        >
                            <AppLogo />
                        </Link>

                        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                            Field Operations System
                        </p>
                    </div>

                    {/* Authentication content */}
                    <div className="space-y-5 p-6">

                        {(title || description) && (
                            <div className="space-y-1.5 text-center">
                                {title && (
                                    <h1 className="text-xl font-bold tracking-tight text-foreground">
                                        {title}
                                    </h1>
                                )}

                                {description && (
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        {description}
                                    </p>
                                )}
                            </div>
                        )}

                        {children}
                    </div>
                </Card>

                {/* Footer */}
                <p className="text-center text-[11px] text-muted-foreground">
                    &copy; {new Date().getFullYear()} Motolite Energy Solutions
                </p>

            </div>
        </div>
    );
}
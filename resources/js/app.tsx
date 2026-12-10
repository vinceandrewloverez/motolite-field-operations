
import { createInertiaApp } from '@inertiajs/react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';

import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

void createInertiaApp({
    title: (title) =>
        title ? `${title} - ${appName}` : appName,

    layout: (name) => {
        switch (true) {
            // Standalone pages without layout restrictions.
            case name === 'welcome':
            case name === 'auth/login':
                return null;

            // Other authentication pages.
            case name.startsWith('auth/'):
                return AuthLayout;

            // Account settings pages.
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];

            // All role-based operational pages.
            default:
                return AppLayout;
        }
    },

    strictMode: true,

    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <Toaster />
            </TooltipProvider>
        );
    },

    // Disable global navigation loading indicator.
    // Solar Matrix is handled by individual submission buttons.
    progress: false,
});

// Initialize saved light or dark mode preference.
initializeTheme();

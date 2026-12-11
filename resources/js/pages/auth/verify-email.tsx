import { Form, Head, Link } from '@inertiajs/react';
import {
    MailCheck,
    Mail,
    LogOut,
    CheckCircle2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { logout } from '@/routes';
import { send } from '@/routes/verification';

export default function VerifyEmail({
    status,
}: {
    status?: string;
}) {
    return (
        <>
            <Head title="Email Verification" />

            <div className="space-y-5">
                <div className="flex justify-center">
                    <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary dark:text-red-400">
                        <MailCheck className="size-8" />
                    </div>
                </div>

                {status === 'verification-link-sent' && (
                    <div
                        role="status"
                        className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400"
                    >
                        <CheckCircle2 className="size-4 shrink-0" />

                        <div className="space-y-1">
                            <p className="font-semibold">
                                Verification email sent
                            </p>

                            <p>
                                A new verification link has been
                                sent to your registered email address.
                            </p>
                        </div>
                    </div>
                )}

                <div className="space-y-1 rounded-lg border border-border bg-muted/50 p-4">
                    <p className="text-xs font-semibold text-foreground">
                        Didn't receive the email?
                    </p>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                        Check your spam or junk folder, or request
                        a new verification link below.
                    </p>
                </div>

                <Form {...send.form()}>
                    {({ processing }) => (
                        <Button
                            type="submit"
                            loading={processing}
                            className="w-full"
                        >
                            <Mail className="size-4" />
                            Resend Verification Email
                        </Button>
                    )}
                </Form>

                <div className="border-t border-border pt-3">
                    <Button
                        asChild
                        variant="ghost"
                        className="w-full text-muted-foreground"
                    >
                        <Link href={logout()} as="button">
                            <LogOut className="size-4" />
                            Log Out
                        </Link>
                    </Button>
                </div>
            </div>
        </>
    );
}

VerifyEmail.layout = {
    title: 'Verify your email',
    description:
        'Check your inbox for a verification link to activate your account.',
};
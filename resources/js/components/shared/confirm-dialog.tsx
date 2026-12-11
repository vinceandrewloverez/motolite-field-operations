import type { ReactNode } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';

type ConfirmDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title?: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'default' | 'destructive';
    processing?: boolean;
    onConfirm: () => void;
    children?: ReactNode;
};

export function ConfirmDialog({
    open,
    onOpenChange,
    title = 'Confirm action',
    description = 'Are you sure you want to proceed?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'default',
    processing = false,
    onConfirm,
    children,
}: ConfirmDialogProps) {
    const destructive = variant === 'destructive';
    const Icon = destructive ? AlertTriangle : Info;

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!processing) {
                    onOpenChange(nextOpen);
                }
            }}
        >
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div
                        className={
                            destructive
                                ? 'mb-2 flex size-11 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400'
                                : 'mb-2 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground'
                        }
                    >
                        <Icon className="size-5" />
                    </div>

                    <DialogTitle className="text-base">
                        {title}
                    </DialogTitle>

                    <DialogDescription className="text-sm">
                        {description}
                    </DialogDescription>
                </DialogHeader>

                {children}

                <DialogFooter className="gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={processing}
                        onClick={() => onOpenChange(false)}
                    >
                        {cancelLabel}
                    </Button>

                    <Button
                        type="button"
                        variant={
                            destructive
                                ? 'destructive'
                                : 'default'
                        }
                        loading={processing}
                        onClick={onConfirm}
                    >
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
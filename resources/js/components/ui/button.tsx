
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/lib/utils';
import Loader from '@/components/ui/loader';

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[color,box-shadow] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
    {
        variants: {
            variant: {
                default:
                    'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
                destructive:
                    'bg-destructive text-white shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
                outline:
                    'border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground',
                secondary:
                    'bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80',
                ghost:
                    'hover:bg-accent hover:text-accent-foreground',
                link:
                    'text-primary underline-offset-4 hover:underline',
            },

            size: {
                default: 'h-9 px-4 py-2 has-[>svg]:px-3',
                sm: 'h-8 rounded-md px-3 has-[>svg]:px-2.5',
                lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
                icon: 'size-9',
            },
        },

        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    },
);

type ButtonProps = React.ComponentProps<'button'> &
    VariantProps<typeof buttonVariants> & {
        asChild?: boolean;
        loading?: boolean;
    };

function Button({
    className,
    variant,
    size,
    asChild = false,
    loading = false,
    disabled,
    children,
    ...props
}: ButtonProps) {
    const classes = cn(
        buttonVariants({ variant, size }),
        className,
    );

    // Preserve existing Link and Slot functionality.
    if (asChild) {
        return (
            <Slot
                data-slot="button"
                className={classes}
                {...props}
            >
                {children}
            </Slot>
        );
    }

    return (
        <button
            {...props}
            data-slot="button"
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            className={cn(
                classes,
                loading && 'relative disabled:opacity-100',
            )}
        >
            {loading ? (
                <>
                    {/* Preserve original button dimensions */}
                    <span className="invisible inline-flex items-center justify-center gap-2">
                        {children}
                    </span>

                    {/* Solar Matrix saving animation */}
                    <span
                        aria-hidden="true"
                        className="absolute inset-0 flex items-center justify-center"
                    >
                        <Loader
                            size="sm"
                            className="text-current dark:text-current"
                        />
                    </span>
                </>
            ) : (
                children
            )}
        </button>
    );
}

export { Button, buttonVariants };

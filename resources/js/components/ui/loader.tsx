
import { cn } from '@/lib/utils';

type LoaderProps = {
    size?: 'sm' | 'md' | 'lg' | 'xl';
    variant?: 'inline' | 'page' | 'overlay';
    className?: string;
};

const sizes = {
    sm: 'size-5',
    md: 'size-8',
    lg: 'size-12',
    xl: 'size-16',
};

export function Loader({
    size = 'md',
    variant = 'inline',
    className,
}: LoaderProps) {
    const matrix = (
        <span
            role="status"
            aria-label="Processing"
            className={cn(
                'inline-grid shrink-0 grid-cols-3',
                'grid-rows-3 gap-[8%]',
                '-skew-x-[10deg]',
                'text-[#ce1026] dark:text-red-400',
                sizes[size],
                className,
            )}
        >
            {Array.from({ length: 9 }, (_, index) => {
                const row = Math.floor(index / 3);
                const column = index % 3;

                return (
                    <span
                        key={index}
                        aria-hidden="true"
                        className={cn(
                            'rounded-[12%] bg-current',
                            'animate-[solar-matrix_1.5s_ease-in-out_infinite]',
                            'motion-reduce:animate-none',
                        )}
                        style={{
                            animationDelay: `${
                                (row + column) * 0.15
                            }s`,
                        }}
                    />
                );
            })}
        </span>
    );

    if (variant === 'overlay') {
        return (
            <div
                className={cn(
                    'fixed inset-0 z-[9999]',
                    'flex items-center justify-center',
                    'bg-background/65 backdrop-blur-[3px]',
                )}
            >
                {matrix}
            </div>
        );
    }

    if (variant === 'page') {
        return (
            <div className="flex min-h-[60vh] flex-1 items-center justify-center">
                {matrix}
            </div>
        );
    }

    return matrix;
}

export default Loader;

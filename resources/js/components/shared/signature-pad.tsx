import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';

type Props = {
    label: string;
    value: string | null;
    onChange: (value: string | null) => void;
    disabled?: boolean;
};

const WIDTH = 900;
const HEIGHT = 260;

export function SignaturePad({ label, value, onChange, disabled = false }: Props) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const drawingRef = useRef(false);
    const [hasInk, setHasInk] = useState(Boolean(value));

    function context() {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#111827';
        ctx.fillStyle = '#111827';
        return ctx;
    }

    function clearCanvas() {
        const canvas = canvasRef.current;
        const ctx = context();
        if (!canvas || !ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    useEffect(() => {
        clearCanvas();
        setHasInk(Boolean(value));
        if (!value) return;

        const image = new Image();
        image.onload = () => {
            const ctx = context();
            if (ctx) ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
        };
        image.src = value;
    }, [value]);

    function point(event: ReactPointerEvent<HTMLCanvasElement>) {
        const canvas = event.currentTarget;
        const bounds = canvas.getBoundingClientRect();
        return {
            x: (event.clientX - bounds.left) * (canvas.width / bounds.width),
            y: (event.clientY - bounds.top) * (canvas.height / bounds.height),
        };
    }

    function start(event: ReactPointerEvent<HTMLCanvasElement>) {
        if (disabled) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const ctx = context();
        if (!ctx) return;
        const { x, y } = point(event);
        drawingRef.current = true;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, y);
        setHasInk(true);
    }

    function move(event: ReactPointerEvent<HTMLCanvasElement>) {
        if (!drawingRef.current || disabled) return;
        event.preventDefault();
        const ctx = context();
        if (!ctx) return;
        const { x, y } = point(event);
        ctx.lineTo(x, y);
        ctx.stroke();
    }

    function finish(event: ReactPointerEvent<HTMLCanvasElement>) {
        if (!drawingRef.current || disabled) return;
        event.preventDefault();
        drawingRef.current = false;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        const canvas = canvasRef.current;
        if (canvas) onChange(canvas.toDataURL('image/png'));
    }

    function clear() {
        if (disabled) return;
        clearCanvas();
        setHasInk(false);
        onChange(null);
    }

    return <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">{label} <span className="text-destructive">*</span></p>
            <button type="button" disabled={disabled || !hasInk} onClick={clear} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                <RotateCcw size={14}/> Clear
            </button>
        </div>
        <div className={`relative overflow-hidden rounded-lg border bg-white ${hasInk?'border-[#3f5fc9]':'border-border'} ${disabled?'opacity-75':''}`}>
            <canvas
                ref={canvasRef}
                width={WIDTH}
                height={HEIGHT}
                aria-label={`${label} drawing area`}
                className={`block aspect-[45/13] w-full touch-none ${disabled?'cursor-not-allowed':'cursor-crosshair'}`}
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={finish}
            />
            {!hasInk&&<span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-zinc-400">Sign inside this box</span>}
            <span className="pointer-events-none absolute bottom-4 left-[10%] right-[10%] border-b border-zinc-300"/>
        </div>
        <p className="text-xs text-muted-foreground">This drawing stays in this browser session and is embedded only in the finalized PDF.</p>
    </div>;
}

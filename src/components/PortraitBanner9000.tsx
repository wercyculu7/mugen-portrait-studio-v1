import { useRef, useState, useCallback, useEffect } from 'react';
import { Download, Loader2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';

const CANVAS_W = 3840;
const CANVAS_H = 476;
const CHAR_BOX = 750;
const BUCKET = 'layer-pngs';
const STORAGE_PATH = 'group-9000';

// Character box positions (estimated from PSD guides)
const CHAR_BOXES = [
  { x: 30, y: 0, mirror: false },    // Player 1 (left)
  { x: 1750, y: 0, mirror: true },   // Player 2 (right, mirrored)
];

// Name text positions (from PSD: 000 MOLDE DO NOME)
const NAME_POSITIONS = [
  { x: 107, y: 252, w: 523, h: 143 },
  { x: 2027, y: 252, w: 523, h: 143 },
];

// Static layers to load from storage
const LAYER_DEFS = [
  { id: 'layer-9000-molde-preto', x: 0, y: 0, w: 3840, h: 210, order: 1 },
  { id: 'layer-9000-nome-1', x: 107, y: 252, w: 523, h: 143, order: 5 },
  { id: 'layer-9000-nome-2', x: 2027, y: 252, w: 523, h: 143, order: 5 },
];

interface LoadedImg {
  el: HTMLImageElement;
  url: string;
}

interface Props {
  characterImage: HTMLImageElement | null;
  characterName: string;
  className?: string;
}

export function PortraitBanner9000({ characterImage, characterName, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ pid: number; sx: number; sy: number; sl: number; st: number } | null>(null);

  const [zoom, setZoom] = useState(0.35);
  const [autoFit, setAutoFit] = useState(0.35);
  const [isPanning, setIsPanning] = useState(false);
  const [layerImgs, setLayerImgs] = useState<Record<string, LoadedImg>>({});
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('Carregando assets...');

  // Load layer PNGs from storage
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const { data: files } = await supabase.storage.from(BUCKET).list(STORAGE_PATH, { limit: 100 });
        if (!files || files.length === 0) {
          setStatus('Nenhum asset do grupo 9000 — suba os PNGs');
          setLoading(false);
          return;
        }

        const loaded: Record<string, LoadedImg> = {};
        await Promise.all(
          files.map(async (f) => {
            const layerId = f.name.replace(/\.png$/i, '');
            if (!LAYER_DEFS.some(l => l.id === layerId)) return;
            try {
              const { data } = supabase.storage.from(BUCKET).getPublicUrl(`${STORAGE_PATH}/${f.name}`);
              const img = new Image();
              img.crossOrigin = 'anonymous';
              await new Promise<void>((res, rej) => {
                img.onload = () => res();
                img.onerror = () => rej();
                img.src = data.publicUrl + '?t=' + Date.now();
              });
              if (!cancelled) loaded[layerId] = { el: img, url: data.publicUrl };
            } catch { /* skip */ }
          }),
        );
        if (!cancelled) {
          setLayerImgs(loaded);
          setStatus(`Pronto · ${CANVAS_W}×${CANVAS_H}px`);
        }
      } catch {
        setStatus('Erro ao carregar assets');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  // Auto-fit zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const cw = Math.max(el.clientWidth - 32, 1);
      const fit = Math.min(cw / CANVAS_W, 1);
      setAutoFit(fit);
      setZoom(prev => prev === 0.35 ? fit : prev);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw canvas
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. Draw static layers (molde preto, name molds)
    for (const def of LAYER_DEFS.sort((a, b) => a.order - b.order)) {
      const img = layerImgs[def.id];
      if (img) {
        ctx.drawImage(img.el, def.x, def.y, def.w, def.h);
      }
    }

    // 2. Draw character boxes (750×750, on top of molde preto)
    if (characterImage) {
      for (const box of CHAR_BOXES) {
        ctx.save();

        // Clip to canvas bounds (box extends below canvas)
        ctx.beginPath();
        ctx.rect(box.x, box.y, CHAR_BOX, Math.min(CHAR_BOX, CANVAS_H));
        ctx.clip();

        if (box.mirror) {
          // Flip horizontally
          ctx.translate(box.x + CHAR_BOX, box.y);
          ctx.scale(-1, 1);
        } else {
          ctx.translate(box.x, box.y);
        }

        // Scale to fit width, align to top
        const scale = CHAR_BOX / characterImage.naturalWidth;
        const drawW = CHAR_BOX;
        const drawH = characterImage.naturalHeight * scale;
        ctx.drawImage(characterImage, 0, 0, drawW, drawH);

        ctx.restore();
      }
    }

    // 3. Draw guide rectangles (temporary — semi-transparent outlines)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 0, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 5]);
    for (const box of CHAR_BOXES) {
      ctx.strokeRect(box.x, box.y, CHAR_BOX, CHAR_BOX);
    }
    ctx.restore();

    // 4. Draw name text
    if (characterName) {
      ctx.save();
      ctx.font = '48px "GillSans-CondensedBold", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < NAME_POSITIONS.length; i++) {
        const pos = NAME_POSITIONS[i];
        const cx = pos.x + pos.w / 2;
        const cy = pos.y + pos.h / 2;

        ctx.save();
        if (i === 1) {
          // Mirror text for Player 2
          ctx.translate(cx, cy);
          ctx.scale(-1, 1);
          ctx.translate(-cx, -cy);
        }

        // Text stroke (outline)
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeText(characterName, cx, cy);

        // Text fill
        ctx.fillStyle = '#ffffff';
        ctx.fillText(characterName, cx, cy);
        ctx.restore();
      }
      ctx.restore();
    }
  }, [layerImgs, characterImage, characterName]);

  useEffect(() => {
    render();
  }, [render]);

  // Zoom controls
  const applyZoom = useCallback((next: number) => {
    const viewport = containerRef.current;
    const clamped = Math.max(0.05, Math.min(3, next));
    if (!viewport) { setZoom(clamped); return; }
    const focusX = viewport.scrollLeft + viewport.clientWidth / 2;
    const canvasX = focusX / Math.max(zoom, 0.0001);
    setZoom(clamped);
    requestAnimationFrame(() => {
      const v = containerRef.current;
      if (v) v.scrollLeft = Math.max(canvasX * clamped - v.clientWidth / 2, 0);
    });
  }, [zoom]);

  // Panning
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const v = containerRef.current;
    if (!v) return;
    panRef.current = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, sl: v.scrollLeft, st: v.scrollTop };
    setIsPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = containerRef.current;
    const p = panRef.current;
    if (!v || !p || p.pid !== e.pointerId) return;
    v.scrollLeft = p.sl - (e.clientX - p.sx);
    v.scrollTop = p.st - (e.clientY - p.sy);
  }, []);

  const handlePointerEnd = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panRef.current?.pid !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    panRef.current = null;
    setIsPanning(false);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1));
  }, [applyZoom, zoom]);

  // Export
  const handleExport = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const SUPERSAMPLE = 2;
    const out = document.createElement('canvas');
    out.width = CANVAS_W * SUPERSAMPLE;
    out.height = CANVAS_H * SUPERSAMPLE;
    const outCtx = out.getContext('2d', { colorSpace: 'srgb' });
    if (!outCtx) return;

    outCtx.scale(SUPERSAMPLE, SUPERSAMPLE);

    // Re-render at 2x
    outCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';

    for (const def of LAYER_DEFS.sort((a, b) => a.order - b.order)) {
      const img = layerImgs[def.id];
      if (img) outCtx.drawImage(img.el, def.x, def.y, def.w, def.h);
    }

    if (characterImage) {
      for (const box of CHAR_BOXES) {
        outCtx.save();
        outCtx.beginPath();
        outCtx.rect(box.x, box.y, CHAR_BOX, Math.min(CHAR_BOX, CANVAS_H));
        outCtx.clip();
        if (box.mirror) {
          outCtx.translate(box.x + CHAR_BOX, box.y);
          outCtx.scale(-1, 1);
        } else {
          outCtx.translate(box.x, box.y);
        }
        const scale = CHAR_BOX / characterImage.naturalWidth;
        outCtx.drawImage(characterImage, 0, 0, CHAR_BOX, characterImage.naturalHeight * scale);
        outCtx.restore();
      }
    }

    if (characterName) {
      outCtx.save();
      outCtx.font = '48px "GillSans-CondensedBold", Arial, sans-serif';
      outCtx.textAlign = 'center';
      outCtx.textBaseline = 'middle';
      for (let i = 0; i < NAME_POSITIONS.length; i++) {
        const pos = NAME_POSITIONS[i];
        const cx = pos.x + pos.w / 2;
        const cy = pos.y + pos.h / 2;
        outCtx.save();
        if (i === 1) {
          outCtx.translate(cx, cy);
          outCtx.scale(-1, 1);
          outCtx.translate(-cx, -cy);
        }
        outCtx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        outCtx.lineWidth = 5;
        outCtx.lineJoin = 'round';
        outCtx.strokeText(characterName, cx, cy);
        outCtx.fillStyle = '#ffffff';
        outCtx.fillText(characterName, cx, cy);
        outCtx.restore();
      }
      outCtx.restore();
    }

    out.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portrait-9000-export.png';
      a.click();
      URL.revokeObjectURL(url);
      setStatus(`PNG exportado em ${out.width}×${out.height}px (2× lossless)!`);
    }, 'image/png');
  }, [layerImgs, characterImage, characterName]);

  const previewW = Math.max(Math.round(CANVAS_W * zoom), 1);
  const previewH = Math.max(Math.round(CANVAS_H * zoom), 1);

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {/* Status bar */}
      <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {loading ? (
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
          ) : (
            <div className="w-2 h-2 rounded-full bg-primary" />
          )}
          <span className="text-xs text-muted-foreground">{status}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground font-mono">{CANVAS_W}×{CANVAS_H}</span>
          <Button onClick={handleExport} disabled={loading} size="sm" className="gap-1.5 text-xs">
            <Download className="w-3.5 h-3.5" />
            Exportar PNG
          </Button>
        </div>
      </div>

      {!characterImage && (
        <div className="flex items-center gap-2 text-muted-foreground bg-muted/20 rounded-lg p-2.5 text-xs">
          ⬆ Suba um personagem no compositor 9001 acima — ele aparecerá aqui automaticamente.
        </div>
      )}

      {/* Preview */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Preview — Grupo 9000,0</h3>
            <p className="text-[11px] text-muted-foreground">Arraste para navegar · Ctrl/⌘ + scroll para zoom</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(zoom - 0.1)}>
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <button
              onClick={() => applyZoom(1)}
              className="text-xs font-mono text-muted-foreground w-12 text-center hover:text-foreground transition-colors"
            >
              {Math.round(zoom * 100)}%
            </button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(zoom + 0.1)}>
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(autoFit)}>
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div
          ref={containerRef}
          className="overflow-auto touch-none"
          onWheel={handleWheel}
          style={{
            background: `repeating-conic-gradient(#c8c8c8 0% 25%, #e8e8e8 0% 50%) 50% / 16px 16px`,
            minHeight: 160,
            height: Math.max(previewH + 32, 160),
          }}
        >
          <div className="min-h-full min-w-full p-4">
            {loading ? (
              <div className="flex min-h-[160px] flex-col items-center justify-center gap-3 text-muted-foreground">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <span className="text-sm">Carregando assets...</span>
              </div>
            ) : (
              <div className="relative overflow-hidden" style={{ width: previewW, height: previewH }}>
                <canvas
                  ref={canvasRef}
                  className={cn(
                    'block origin-top-left select-none',
                    isPanning ? 'cursor-grabbing' : 'cursor-grab',
                  )}
                  style={{ width: previewW, height: previewH, imageRendering: 'auto' }}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

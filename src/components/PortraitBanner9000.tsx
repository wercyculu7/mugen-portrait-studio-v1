import { useRef, useState, useCallback, useEffect } from 'react';
import { Download, Loader2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Direct imports — all assets from the PSD
import moldeDoNomePng from '@/assets/9000/molde_do_nome.png';
import moldePreto from '@/assets/9000/molde_preto.png';
import moldeRosa from '@/assets/9000/molde_rosa.png';
import ret1TopoPng from '@/assets/9000/retangulo_1_topo.png';
import ret2LateralPng from '@/assets/9000/retangulo_2_lateral.png';
import ret2Lateral2Png from '@/assets/9000/retangulo_2_lateral_2.png';
import ret3ImagemPng from '@/assets/9000/retangulo_3_imagem.png';
import ret3Imagem2Png from '@/assets/9000/retangulo_3_imagem_2.png';
import portraitSlotPng from '@/assets/9000/portrait_slot.png';

const CANVAS_W = 3840;
const CANVAS_H = 476;

/**
 * All layers positioned exactly per PSD extraction.
 * Layers with pos (0,0) and 0×0 from PSD extractor are placed at (0,0)
 * using their actual pixel dimensions.
 * renderOrder: lower = drawn first (behind).
 */
interface LayerDef {
  id: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  order: number;
  mirror?: boolean;
}

// PSD layer order (bottom to top in Photoshop = first drawn):
// 1. molde rosa          (0, 0)  3840×285  — MISSING PNG (user needs to upload)
// 2. molde preto         (0, 0)  3840×210  — MISSING PNG (user needs to upload)
// 3. 000 MOLDE DO NOME   (107, 252)  523×143
// 4. 000 MOLDE DO NOME   (2027, 252)  523×143
// 5. Retângulo 3 imagem  (0, 0)  7×206
// 6. Retângulo 3 imagem 2(0, 0)  7×206
// 7. Retângulo 1 topo    (0, 0)  1920×2
// 8. Retângulo 2 lateral (0, 0)  6×229
// 9. Retângulo 2 lateral 2 (0, 0) 6×229

// Portrait slots (206×206) — user-created guides for where portraits go
// Positioned at (0, 0) for now — user will confirm exact positions

const ALL_LAYERS: LayerDef[] = [
  // Name molds (from PSD with confirmed positions)
  { id: 'nome-1',      src: moldeDoNomePng,  x: 107,  y: 252, w: 523, h: 143, order: 3 },
  { id: 'nome-2',      src: moldeDoNomePng,  x: 2027, y: 252, w: 523, h: 143, order: 3 },

  // Portrait slots (206×206) — guide squares
  { id: 'portrait-1',  src: portraitSlotPng,  x: 0, y: 0, w: 206, h: 206, order: 2 },
  { id: 'portrait-2',  src: portraitSlotPng,  x: 1920, y: 0, w: 206, h: 206, order: 2 },

  // Guide rectangles (all at PSD position 0,0, drawn at original pixel size)
  { id: 'ret3-img',    src: ret3ImagemPng,   x: 0, y: 0, w: 7, h: 206, order: 4 },
  { id: 'ret3-img2',   src: ret3Imagem2Png,  x: 0, y: 0, w: 7, h: 206, order: 4 },
  { id: 'ret1-topo',   src: ret1TopoPng,     x: 0, y: 0, w: 1920, h: 2, order: 5 },
  { id: 'ret2-lat',    src: ret2LateralPng,  x: 0, y: 0, w: 6, h: 229, order: 5 },
  { id: 'ret2-lat2',   src: ret2Lateral2Png, x: 0, y: 0, w: 6, h: 229, order: 5 },
];

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed: ${src}`));
    img.src = src;
  });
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
  const [loadedLayers, setLoadedLayers] = useState<{ img: HTMLImageElement; def: LayerDef }[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('Carregando assets...');

  // Load all assets
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const results = await Promise.all(
          ALL_LAYERS.map(async (def) => {
            const img = await loadImg(def.src);
            return { img, def };
          }),
        );
        if (!cancelled) {
          setLoadedLayers(results.sort((a, b) => a.def.order - b.def.order));
          setStatus(`Pronto · ${CANVAS_W}×${CANVAS_H}px · Faltam: molde_preto.png e molde_rosa.png`);
        }
      } catch {
        if (!cancelled) setStatus('Erro ao carregar assets');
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

  // Draw
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.imageSmoothingEnabled = false; // pixel-perfect, no smoothing

    // Draw all layers in order (no scaling — original pixel size at PSD positions)
    for (const { img, def } of loadedLayers) {
      ctx.save();
      if (def.mirror) {
        ctx.translate(def.x + def.w, def.y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0);
      } else {
        ctx.drawImage(img, def.x, def.y);
      }
      ctx.restore();
    }

    // Draw name text on top of name molds
    if (characterName) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.font = '48px "GillSans-CondensedBold", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const nameSlots = [
        { x: 107, y: 252, w: 523, h: 143 },
        { x: 2027, y: 252, w: 523, h: 143 },
      ];

      for (let i = 0; i < nameSlots.length; i++) {
        const pos = nameSlots[i];
        const cx = pos.x + pos.w / 2;
        const cy = pos.y + pos.h / 2;

        ctx.save();
        if (i === 1) {
          ctx.translate(cx, cy);
          ctx.scale(-1, 1);
          ctx.translate(-cx, -cy);
        }
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeText(characterName, cx, cy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(characterName, cx, cy);
        ctx.restore();
      }
      ctx.restore();
    }

    // Placeholder labels for missing layers
    ctx.save();
    ctx.font = '24px Arial';
    ctx.fillStyle = 'rgba(255, 0, 0, 0.5)';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ FALTA: molde_preto.png (3840×210)', CANVAS_W / 2, 105);
    ctx.fillText('⚠ FALTA: molde_rosa.png (3840×285) — vai por cima de tudo', CANVAS_W / 2, 430);
    ctx.restore();
  }, [loadedLayers, characterName]);

  useEffect(() => { render(); }, [render]);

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

  const handleExport = useCallback(() => {
    const SUPERSAMPLE = 2;
    const out = document.createElement('canvas');
    out.width = CANVAS_W * SUPERSAMPLE;
    out.height = CANVAS_H * SUPERSAMPLE;
    const ctx = out.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
    ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
    ctx.imageSmoothingEnabled = false;

    for (const { img, def } of loadedLayers) {
      ctx.save();
      if (def.mirror) {
        ctx.translate(def.x + def.w, def.y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0);
      } else {
        ctx.drawImage(img, def.x, def.y);
      }
      ctx.restore();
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
  }, [loadedLayers]);

  const previewW = Math.max(Math.round(CANVAS_W * zoom), 1);
  const previewH = Math.max(Math.round(CANVAS_H * zoom), 1);

  return (
    <div className={cn('flex flex-col gap-4', className)}>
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

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Preview — Grupo 9000,0</h3>
            <p className="text-[11px] text-muted-foreground">Todas as camadas nas posições do PSD · Ctrl/⌘ + scroll para zoom</p>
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

import { useRef, useState, useCallback, useEffect } from 'react';
import { Download, Loader2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Direct imports — no storage loading needed
import moldeDoNomePng from '@/assets/9000/molde_do_nome.png';
import ret1TopoPng from '@/assets/9000/retangulo_1_topo.png';
import ret2LateralPng from '@/assets/9000/retangulo_2_lateral.png';
import ret2Lateral2Png from '@/assets/9000/retangulo_2_lateral_2.png';
import ret3ImagemPng from '@/assets/9000/retangulo_3_imagem.png';
import ret3Imagem2Png from '@/assets/9000/retangulo_3_imagem_2.png';

const CANVAS_W = 3840;
const CANVAS_H = 476;
const CHAR_BOX = 750;

// PSD-based positions (confirmed from extraction)
const MOLDE_PRETO = { x: 0, y: 0, w: 3840, h: 210 };
const MOLDE_NOME_1 = { x: 107, y: 252, w: 523, h: 143 };
const MOLDE_NOME_2 = { x: 2027, y: 252, w: 523, h: 143 };

// Guide rectangles — positions estimated from layout context
// retangulo_1_topo (1920×2): thin horizontal line at top
const RET_1_TOPO = { x: 0, y: 0, w: 1920, h: 2 };
// retangulo_2_lateral (6×229): left side vertical guide
const RET_2_LATERAL = { x: 0, y: 0, w: 6, h: 229 };
// retangulo_2_lateral_2 (6×229): right side vertical guide
const RET_2_LATERAL_2 = { x: 1914, y: 0, w: 6, h: 229 };
// retangulo_3_imagem (7×206): left character area edge marker
const RET_3_IMAGEM = { x: 100, y: 2, w: 7, h: 206 };
// retangulo_3_imagem_2 (7×206): right character area edge marker
const RET_3_IMAGEM_2 = { x: 2020, y: 2, w: 7, h: 206 };

// Character box positions (derived from guide rectangles)
const CHAR_BOXES = [
  { x: 107, y: 0, mirror: false },   // Player 1 (left, aligned with name mold)
  { x: 2027, y: 0, mirror: true },   // Player 2 (right, mirrored)
];

interface AssetEntry {
  src: string;
  pos: { x: number; y: number; w: number; h: number };
  order: number;
}

// All assets in render order
const LAYER_ASSETS: AssetEntry[] = [
  // Guide rectangles (behind everything, temporary)
  { src: ret3ImagemPng,   pos: RET_3_IMAGEM,    order: 0 },
  { src: ret3Imagem2Png,  pos: RET_3_IMAGEM_2,  order: 0 },
  { src: ret1TopoPng,     pos: RET_1_TOPO,       order: 0 },
  { src: ret2LateralPng,  pos: RET_2_LATERAL,    order: 0 },
  { src: ret2Lateral2Png, pos: RET_2_LATERAL_2,  order: 0 },
  // Name molds (same PNG, two positions)
  { src: moldeDoNomePng,  pos: MOLDE_NOME_1,     order: 5 },
  { src: moldeDoNomePng,  pos: MOLDE_NOME_2,     order: 5 },
];

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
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
  const [loadedAssets, setLoadedAssets] = useState<{ img: HTMLImageElement; entry: AssetEntry }[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('Carregando assets...');

  // Load all embedded assets on mount
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const results = await Promise.all(
          LAYER_ASSETS.map(async (entry) => {
            const img = await loadImg(entry.src);
            return { img, entry };
          }),
        );
        if (!cancelled) {
          setLoadedAssets(results.sort((a, b) => a.entry.order - b.entry.order));
          setStatus(`Pronto · ${CANVAS_W}×${CANVAS_H}px`);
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

    // 1. Draw molde preto (solid black bar)
    ctx.fillStyle = '#000000';
    ctx.fillRect(MOLDE_PRETO.x, MOLDE_PRETO.y, MOLDE_PRETO.w, MOLDE_PRETO.h);

    // 2. Draw character in 750×750 boxes (on top of molde preto)
    if (characterImage) {
      for (const box of CHAR_BOXES) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(box.x, box.y, CHAR_BOX, Math.min(CHAR_BOX, CANVAS_H));
        ctx.clip();

        if (box.mirror) {
          ctx.translate(box.x + CHAR_BOX, box.y);
          ctx.scale(-1, 1);
        } else {
          ctx.translate(box.x, box.y);
        }

        // Scale to fit width, align to top (original quality)
        const scale = CHAR_BOX / characterImage.naturalWidth;
        const drawW = CHAR_BOX;
        const drawH = characterImage.naturalHeight * scale;
        ctx.drawImage(characterImage, 0, 0, drawW, drawH);
        ctx.restore();
      }
    }

    // 3. Draw all loaded asset layers (guides, name molds)
    for (const { img, entry } of loadedAssets) {
      ctx.drawImage(img, entry.pos.x, entry.pos.y, entry.pos.w, entry.pos.h);
    }

    // 4. Draw name text (on top of name molds)
    if (characterName) {
      ctx.save();
      ctx.font = '48px "GillSans-CondensedBold", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const nameSlots = [MOLDE_NOME_1, MOLDE_NOME_2];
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

        // Stroke outline
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeText(characterName, cx, cy);

        // Fill
        ctx.fillStyle = '#ffffff';
        ctx.fillText(characterName, cx, cy);
        ctx.restore();
      }
      ctx.restore();
    }
  }, [loadedAssets, characterImage, characterName]);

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

  // Export (2× supersampling, lossless)
  const handleExport = useCallback(() => {
    const SUPERSAMPLE = 2;
    const out = document.createElement('canvas');
    out.width = CANVAS_W * SUPERSAMPLE;
    out.height = CANVAS_H * SUPERSAMPLE;
    const ctx = out.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;

    ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Molde preto
    ctx.fillStyle = '#000000';
    ctx.fillRect(MOLDE_PRETO.x, MOLDE_PRETO.y, MOLDE_PRETO.w, MOLDE_PRETO.h);

    // Characters
    if (characterImage) {
      for (const box of CHAR_BOXES) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(box.x, box.y, CHAR_BOX, Math.min(CHAR_BOX, CANVAS_H));
        ctx.clip();
        if (box.mirror) {
          ctx.translate(box.x + CHAR_BOX, box.y);
          ctx.scale(-1, 1);
        } else {
          ctx.translate(box.x, box.y);
        }
        const scale = CHAR_BOX / characterImage.naturalWidth;
        ctx.drawImage(characterImage, 0, 0, CHAR_BOX, characterImage.naturalHeight * scale);
        ctx.restore();
      }
    }

    // Layer assets (skip guide rectangles in export — order 0)
    for (const { img, entry } of loadedAssets) {
      if (entry.order > 0) {
        ctx.drawImage(img, entry.pos.x, entry.pos.y, entry.pos.w, entry.pos.h);
      }
    }

    // Name text
    if (characterName) {
      ctx.save();
      ctx.font = '48px "GillSans-CondensedBold", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const nameSlots = [MOLDE_NOME_1, MOLDE_NOME_2];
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
  }, [loadedAssets, characterImage, characterName]);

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

      {!characterImage && (
        <div className="flex items-center gap-2 text-muted-foreground bg-muted/20 rounded-lg p-2.5 text-xs">
          ⬆ Suba um personagem no compositor 9001 acima — ele aparecerá aqui automaticamente.
        </div>
      )}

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

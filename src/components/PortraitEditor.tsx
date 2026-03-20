import { useRef, useState, useCallback, useEffect, useMemo, type CSSProperties } from 'react';
import {
  Upload, Download, Type, AlertCircle,
  Loader2, ZoomIn, ZoomOut, RotateCcw, Layers,
  Eye, EyeOff, ChevronDown, ChevronRight,
  Save, Cloud, CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import type { PsdInfo, PsdLayerInfo } from '@/lib/psdParser';
import {
  buildPortraitRenderPlan,
  drawPortraitRenderPlanToCanvas,
  flattenLayers,
  getLayerPersistKey,
  mapStoredFilesToLayerIds,
  normalizeLayerName,
  type LayerImageMap,
  type PortraitLayerImage,
  type PortraitRenderPlanItem,
} from '@/lib/portraitCompositor';

interface PortraitEditorProps {
  psdInfo: PsdInfo;
  groupId: string;
  className?: string;
}

function revokeLayerImageUrls(images: LayerImageMap) {
  Object.values(images).forEach((image) => {
    if (image.objectUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(image.objectUrl);
    }
  });
}

const BUCKET = 'layer-pngs';

async function saveLayerPng(groupId: string, layer: PsdLayerInfo, file: File): Promise<string> {
  const path = `group-${groupId}/${getLayerPersistKey(layer)}.png`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: true, contentType: 'image/png' });

  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

async function listSavedPngPaths(groupId: string, layers: PsdLayerInfo[]): Promise<Record<string, string>> {
  const folder = `group-${groupId}`;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(folder, { limit: 500, sortBy: { column: 'name', order: 'asc' } });

  if (error || !data) return {};

  const fileMap = mapStoredFilesToLayerIds(layers, data.map(file => file.name));
  const paths: Record<string, string> = {};

  for (const [layerId, fileName] of Object.entries(fileMap)) {
    paths[layerId] = `${folder}/${fileName}`;
  }

  return paths;
}

function loadImageFromBlob(blob: Blob, source: 'cloud' | 'local'): Promise<PortraitLayerImage> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new window.Image();

    img.onload = () => {
      resolve({
        element: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        source,
        objectUrl,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Falha ao carregar imagem'));
    };

    img.src = objectUrl;
  });
}

async function downloadSavedPng(path: string): Promise<PortraitLayerImage> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  return loadImageFromBlob(data, 'cloud');
}

function getPreviewImageStyle(item: PortraitRenderPlanItem): CSSProperties {
  if (item.transform) {
    return {
      position: 'absolute',
      left: 0,
      top: 0,
      width: item.width,
      height: item.height,
      opacity: item.opacity,
      transformOrigin: '0 0',
      transform: `matrix(${item.transform.a}, ${item.transform.b}, ${item.transform.c}, ${item.transform.d}, ${item.transform.tx}, ${item.transform.ty})`,
      pointerEvents: 'none',
      userSelect: 'none',
    };
  }

  return {
    position: 'absolute',
    left: item.left,
    top: item.top,
    width: item.width,
    height: item.height,
    opacity: item.opacity,
    pointerEvents: 'none',
    userSelect: 'none',
  };
}

function getPreviewTextStyle(item: PortraitRenderPlanItem): CSSProperties {
  const style = item.textStyle;
  const color = style?.color || { r: 255, g: 255, b: 255 };

  return {
    position: 'absolute',
    left: item.left,
    top: item.top,
    width: Math.max(item.width, 1),
    minHeight: Math.max(item.height, 1),
    opacity: item.opacity,
    color: `rgb(${color.r}, ${color.g}, ${color.b})`,
    fontSize: style?.fontSize || 24,
    fontFamily: `"${style?.fontFamily || 'Arial'}", Arial, sans-serif`,
    textAlign: style?.justification === 'center' ? 'center' : style?.justification === 'right' ? 'right' : 'left',
    lineHeight: 1,
    whiteSpace: 'pre-wrap',
    pointerEvents: 'none',
    userSelect: 'none',
  };
}

export function PortraitEditor({ psdInfo, groupId, className }: PortraitEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState(1);
  const [autoFitZoom, setAutoFitZoom] = useState(1);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('Carregando camadas salvas...');
  const [error, setError] = useState<string | null>(null);

  const [layerImages, setLayerImages] = useState<LayerImageMap>({});
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({});
  const [savedLayers, setSavedLayers] = useState<Set<string>>(new Set());
  const [textOverrides, setTextOverrides] = useState<Record<string, string>>({});
  const [visibility, setVisibility] = useState<Record<string, boolean>>({});

  const [layerPanelOpen, setLayerPanelOpen] = useState(true);
  const [textPanelOpen, setTextPanelOpen] = useState(true);

  const allLayers = useMemo(() => flattenLayers(psdInfo.layers), [psdInfo.layers]);
  const leafLayers = useMemo(
    () => allLayers.filter(layer => layer.type !== 'group' && !layer.isTextLayer),
    [allLayers],
  );
  const textLayers = useMemo(
    () => allLayers.filter(layer => (
      layer.isTextLayer ||
      normalizeLayerName(layer.name).includes('box nome') ||
      normalizeLayerName(layer.name).includes('nome')
    )),
    [allLayers],
  );

  const compositionPlan = useMemo(
    () => buildPortraitRenderPlan(psdInfo.layers, layerImages, textOverrides, visibility),
    [psdInfo.layers, layerImages, textOverrides, visibility],
  );

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const paths = await listSavedPngPaths(groupId, allLayers);
        if (cancelled) return;

        const loaded: LayerImageMap = {};
        const saved = new Set<string>();

        await Promise.all(
          Object.entries(paths).map(async ([layerId, path]) => {
            try {
              const image = await downloadSavedPng(path);
              loaded[layerId] = image;
              saved.add(layerId);
            } catch {
              // skip broken images
            }
          }),
        );

        if (cancelled) {
          revokeLayerImageUrls(loaded);
          return;
        }

        setLayerImages(prev => {
          revokeLayerImageUrls(prev);
          return loaded;
        });
        setSavedLayers(saved);
        setStatus(`${Object.keys(loaded).length} camada(s) carregada(s) da nuvem`);
      } catch {
        if (!cancelled) setStatus('Pronto — associe PNGs às camadas');
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [allLayers, groupId]);

  useEffect(() => () => revokeLayerImageUrls(layerImages), [layerImages]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateFit = () => {
      const cw = Math.max(container.clientWidth - 32, 1);
      const ch = Math.max(container.clientHeight - 32, 1);
      const fitZoom = Math.min(cw / psdInfo.width, ch / psdInfo.height, 1);
      setAutoFitZoom(fitZoom);
      setZoom(current => (current === 1 ? fitZoom : current));
    };

    updateFit();
    const ro = new ResizeObserver(updateFit);
    ro.observe(container);
    return () => ro.disconnect();
  }, [psdInfo.height, psdInfo.width]);

  const renderToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = psdInfo.width;
    canvas.height = psdInfo.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawPortraitRenderPlanToCanvas(ctx, psdInfo.width, psdInfo.height, compositionPlan);
  }, [compositionPlan, psdInfo.height, psdInfo.width]);

  useEffect(() => {
    renderToCanvas();
  }, [renderToCanvas]);

  const handleLayerPngUpload = useCallback(async (layerId: string, file: File) => {
    setProcessing(true);
    setError(null);

    try {
      const image = await loadImageFromBlob(file, 'local');
      setLayerImages(prev => {
        const previous = prev[layerId];
        if (previous?.objectUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(previous.objectUrl);
        }
        return { ...prev, [layerId]: image };
      });
      setPendingFiles(prev => ({ ...prev, [layerId]: file }));
      setSavedLayers(prev => {
        const next = new Set(prev);
        next.delete(layerId);
        return next;
      });
      const layer = allLayers.find(item => item.id === layerId);
      setStatus(`"${file.name}" → "${layer?.name}" (não salvo)`);
    } catch {
      setError(`Falha ao carregar ${file.name}`);
    } finally {
      setProcessing(false);
    }
  }, [allLayers]);

  const handleSaveAll = useCallback(async () => {
    const entries = Object.entries(pendingFiles);
    if (entries.length === 0) {
      setStatus('Nada para salvar — tudo já está na nuvem');
      return;
    }

    setSaving(true);
    setError(null);
    setStatus(`Salvando ${entries.length} PNG(s) na nuvem...`);

    try {
      await Promise.all(
        entries.map(async ([layerId, file]) => {
          const layer = allLayers.find(item => item.id === layerId);
          if (!layer) throw new Error('Camada não encontrada para salvar');
          await saveLayerPng(groupId, layer, file);
        }),
      );

      setSavedLayers(prev => {
        const next = new Set(prev);
        entries.forEach(([id]) => next.add(id));
        return next;
      });
      setPendingFiles({});
      setStatus(`${entries.length} PNG(s) salvos na nuvem! ✓`);
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }, [allLayers, groupId, pendingFiles]);

  const handleExport = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (compositionPlan.length === 0) {
      setError('Nenhuma camada renderizável encontrada para exportar');
      return;
    }

    setProcessing(true);
    setStatus('Exportando PNG...');
    renderToCanvas();

    canvas.toBlob(blob => {
      if (!blob) {
        setError('Falha ao exportar');
        setProcessing(false);
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `portrait-${groupId}-export.png`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('PNG exportado!');
      setProcessing(false);
    }, 'image/png');
  }, [compositionPlan.length, groupId, renderToCanvas]);

  const toggleVisibility = (layerId: string) => {
    setVisibility(prev => ({ ...prev, [layerId]: prev[layerId] === false ? true : false }));
  };

  const getLayerBadge = (layer: PsdLayerInfo) => {
    if (layer.isSmartObject) return { label: 'SO', color: 'bg-chart-1/20 text-chart-1' };
    if (layer.isTextLayer) return { label: 'TXT', color: 'bg-chart-2/20 text-chart-2' };
    return { label: 'IMG', color: 'bg-muted text-muted-foreground' };
  };

  const unsavedCount = Object.keys(pendingFiles).length;
  const previewWidth = Math.max(psdInfo.width * zoom, 1);
  const previewHeight = Math.max(psdInfo.height * zoom, 1);

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {processing || saving ? (
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
          ) : (
            <div className="w-2 h-2 rounded-full bg-primary" />
          )}
          <span className="text-xs text-muted-foreground">{status}</span>
        </div>

        <div className="flex items-center gap-2">
          {unsavedCount > 0 && (
            <span className="text-[10px] text-chart-4 font-medium">
              {unsavedCount} não salvo(s)
            </span>
          )}
          <Button
            onClick={handleSaveAll}
            disabled={saving || unsavedCount === 0}
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Salvar na Nuvem
          </Button>
          <Button onClick={handleExport} disabled={processing || compositionPlan.length === 0} size="sm" className="gap-1.5 text-xs">
            <Download className="w-3.5 h-3.5" />
            Exportar PNG
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-destructive bg-destructive/10 rounded-lg p-2.5">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-xs">{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
          <h3 className="text-sm font-semibold text-foreground">Preview</h3>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom(z => Math.max(0.1, z - 0.1))}>
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <span className="text-xs font-mono text-muted-foreground w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom(z => Math.min(3, z + 0.1))}>
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom(autoFitZoom)}>
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
            <span className="text-xs text-muted-foreground font-mono ml-2">
              {psdInfo.width}×{psdInfo.height}px
            </span>
          </div>
        </div>

        <div
          ref={containerRef}
          className="overflow-auto"
          style={{
            background: `repeating-conic-gradient(hsl(var(--muted)) 0% 25%, hsl(var(--background)) 0% 50%) 50% / 16px 16px`,
            minHeight: 320,
            height: 500,
          }}
        >
          <div className="flex min-h-full items-center justify-center p-4">
            {compositionPlan.length > 0 ? (
              <div className="relative shrink-0 overflow-hidden shadow-lg" style={{ width: previewWidth, height: previewHeight }}>
                <div
                  className="absolute left-0 top-0 origin-top-left"
                  style={{ width: psdInfo.width, height: psdInfo.height, transform: `scale(${zoom})` }}
                >
                  {compositionPlan.map(item => (
                    item.kind === 'image' ? (
                      <img
                        key={item.id}
                        src={item.previewUrl}
                        alt={item.name}
                        draggable={false}
                        className="absolute max-w-none"
                        style={getPreviewImageStyle(item)}
                      />
                    ) : (
                      <div key={item.id} style={getPreviewTextStyle(item)}>
                        {item.text}
                      </div>
                    )
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[240px] items-center justify-center py-12 text-xs text-muted-foreground">
                Associe PNGs às camadas para montar o preview
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            onClick={() => setTextPanelOpen(!textPanelOpen)}
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
          >
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Type className="w-4 h-4 text-primary" />
              Textos ({textLayers.length})
            </span>
            {textPanelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          {textPanelOpen && (
            <div className="px-4 pb-4 space-y-3 border-t border-border">
              {textLayers.length === 0 && (
                <p className="text-xs text-muted-foreground pt-3">Nenhuma camada de texto encontrada</p>
              )}
              {textLayers.map(layer => (
                <div key={layer.id} className="pt-3 space-y-1">
                  <label className="text-[11px] text-muted-foreground font-medium">{layer.name}</label>
                  <input
                    type="text"
                    value={textOverrides[layer.id] || ''}
                    onChange={e => setTextOverrides(prev => ({ ...prev, [layer.id]: e.target.value }))}
                    placeholder={layer.textContent || 'Texto...'}
                    className="w-full h-9 px-3 rounded-md bg-input border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <p className="text-[10px] text-muted-foreground/60 font-mono">
                    pos: {layer.left}, {layer.top} · {layer.width}×{layer.height}px
                    {layer.textStyle && ` · ${layer.textStyle.fontSize}px ${layer.textStyle.fontFamily}`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            onClick={() => setLayerPanelOpen(!layerPanelOpen)}
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
          >
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Camadas ({leafLayers.length})
              <span className="text-[10px] text-muted-foreground font-normal">
                — {Object.keys(layerImages).length} com PNG
              </span>
            </span>
            {layerPanelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          {layerPanelOpen && (
            <div className="max-h-[50vh] overflow-y-auto border-t border-border">
              {leafLayers.map(layer => {
                const hasImage = Boolean(layerImages[layer.id]);
                const isSaved = savedLayers.has(layer.id);
                const isPending = Boolean(pendingFiles[layer.id]);
                const isVisible = visibility[layer.id] !== false;
                const badge = getLayerBadge(layer);

                return (
                  <div
                    key={layer.id}
                    className={cn(
                      'px-4 py-2.5 border-b border-border/50 last:border-b-0 transition-colors',
                      hasImage ? 'bg-primary/5' : 'hover:bg-muted/20',
                    )}
                  >
                    <input
                      ref={el => { fileInputRefs.current[layer.id] = el; }}
                      type="file"
                      accept="image/png,image/*"
                      className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) handleLayerPngUpload(layer.id, file);
                        e.target.value = '';
                      }}
                    />

                    <div className="flex items-center gap-2 mb-1">
                      <button onClick={() => toggleVisibility(layer.id)} className="text-muted-foreground hover:text-foreground">
                        {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-40" />}
                      </button>
                      <span className="text-[11px] text-foreground truncate flex-1 font-medium">{layer.name}</span>
                      <span className={cn('text-[9px] px-1.5 py-0.5 rounded font-semibold', badge.color)}>{badge.label}</span>
                      {hasImage && isSaved && <Cloud className="w-3 h-3 text-primary" />}
                      {hasImage && isPending && <span className="text-[9px] text-chart-4">●</span>}
                    </div>

                    <div className="text-[10px] text-muted-foreground/70 font-mono mb-1.5">
                      pos: {layer.left}, {layer.top} · {layer.width}×{layer.height}px
                      {layer.placedLayerTransform && ' · transform ✓'}
                    </div>

                    <Button
                      variant={hasImage ? 'secondary' : 'outline'}
                      size="sm"
                      className="h-6 text-[10px] gap-1 w-full"
                      onClick={() => fileInputRefs.current[layer.id]?.click()}
                      disabled={processing || saving}
                    >
                      {hasImage ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          PNG associado{isSaved ? ' (nuvem)' : ''} — trocar
                        </>
                      ) : (
                        <>
                          <Upload className="w-3 h-3" />
                          Associar PNG
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono">{psdInfo.width}×{psdInfo.height}px · {psdInfo.colorMode} · {psdInfo.bitDepth}bit</span>
          <span>
            Smart Objects: {allLayers.filter(layer => layer.isSmartObject).length} ·
            Textos: {textLayers.length} ·
            Itens no preview: {compositionPlan.length}
          </span>
        </div>
      </div>
    </div>
  );
}

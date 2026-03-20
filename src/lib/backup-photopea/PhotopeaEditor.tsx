import { useRef, useEffect, useState, useCallback } from 'react';
import {
  Loader2, Upload, Type, Download, Layers, RefreshCw,
  Image, AlertCircle, ChevronDown, ChevronUp,
} from 'lucide-react';
import { optimizeImage, formatBytes } from '@/lib/imageOptimizer';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  createPhotopeaBridge,
  getPhotopeaUrl,
  type PhotopeaBridge,
} from '@/lib/photopeaBridge';

interface PhotopeaEditorProps {
  className?: string;
}

interface LayerInfo {
  fullPath: string;
  name: string;
  kind: 'group' | 'text' | 'smartobject' | 'layer';
}

export function PhotopeaEditor({ className }: PhotopeaEditorProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const bridgeRef = useRef<PhotopeaBridge | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [psdLoaded, setPsdLoaded] = useState(false);
  const [layers, setLayers] = useState<LayerInfo[]>([]);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState<string>('Carregando Photopea...');
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showPhotopea, setShowPhotopea] = useState(false);

  // Text values for each detected text layer
  const [textValues, setTextValues] = useState<Record<string, string>>({});

  const psdInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  

  // Initialize bridge when iframe loads
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handler = (e: MessageEvent) => {
      if (e.source === iframe.contentWindow && e.data === 'done') {
        if (!ready) {
          setReady(true);
          setLoading(false);
          setStatus('Pronto — carregue um template PSD');
          bridgeRef.current = createPhotopeaBridge(iframe);
        }
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [ready]);

  // Load PSD template
  const handleLoadPsd = useCallback(async (file: File) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;

    setProcessing(true);
    setError(null);
    setStatus('Carregando PSD no Photopea...');

    try {
      const buffer = await file.arrayBuffer();
      await bridge.loadFile(buffer);

      await new Promise(r => setTimeout(r, 1500));

      setStatus('Lendo camadas...');
      const layerNames = await bridge.getLayerNames();
      const parsed: LayerInfo[] = layerNames.map(line => {
        const [fullPath, kind] = line.split('|');
        const parts = fullPath.split('/');
        return {
          fullPath,
          name: parts[parts.length - 1],
          kind: (kind as LayerInfo['kind']) || 'layer',
        };
      });
      setLayers(parsed);
      setPsdLoaded(true);
      setStatus(`PSD carregado — ${parsed.length} camadas encontradas`);

      // Initialize text values for text layers
      const textLayers = parsed.filter(l =>
        l.kind === 'text' ||
        l.name.toLowerCase().includes('box nome') ||
        l.name.toLowerCase().includes('nome')
      );
      const initialTexts: Record<string, string> = {};
      textLayers.forEach(l => { initialTexts[l.fullPath] = ''; });
      setTextValues(initialTexts);

      await updatePreview();
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar PSD');
      setStatus('Erro ao carregar PSD');
    } finally {
      setProcessing(false);
    }
  }, []);

  // Upload character image into Traçado 1 and Traçado 2
  const handlePlacePortrait = useCallback(async (file: File) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;

    setProcessing(true);
    setError(null);

    const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const normalizedTargets = new Set(['tracado 1', 'tracado 2']);

    const exactTracadoLayers = layers.filter(l => normalizedTargets.has(normalize(l.name)));
    const fallbackTracadoLayers = layers.filter(l => normalize(l.name).includes('tracado'));

    const candidateLayers = (exactTracadoLayers.length > 0 ? exactTracadoLayers : fallbackTracadoLayers)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const smartObjectTargets = candidateLayers.filter(l => l.kind === 'smartobject').slice(0, 2);
    const targetLayers = (smartObjectTargets.length > 0 ? smartObjectTargets : candidateLayers).slice(0, 2);

    if (targetLayers.length === 0) {
      setError('Não encontrei as camadas "Traçado 1" e "Traçado 2" no PSD.');
      setProcessing(false);
      return;
    }

    try {
      const rawBuffer = await file.arrayBuffer();
      setStatus(`Otimizando imagem (${formatBytes(rawBuffer.byteLength)})...`);

      const optimized = await optimizeImage(rawBuffer);

      if (optimized.wasResized) {
        setStatus(`Imagem otimizada: ${formatBytes(optimized.originalSize)} → ${formatBytes(optimized.optimizedSize)} (${optimized.width}×${optimized.height})`);
        await new Promise(r => setTimeout(r, 800));
      }

      for (const layer of targetLayers) {
        setStatus(`Inserindo em "${layer.name}"...`);
        await bridge.replaceSmartObject(layer.fullPath, optimized.buffer);
      }

      setStatus('Personagem inserido! Atualizando preview...');
      const blob = await bridge.exportPng();
      const url = URL.createObjectURL(blob);
      setPreviewUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setStatus('Pronto!');
    } catch (err: any) {
      setError(err.message || 'Erro ao inserir personagem nos Traçados');
      setStatus('Erro ao inserir personagem');
    } finally {
      setProcessing(false);
    }
  }, [layers]);

  // Update text layer
  const handleSetText = useCallback(async (layerPath: string, text: string) => {
    const bridge = bridgeRef.current;
    if (!bridge || !text.trim()) return;

    const layerName = layerPath.split('/').pop() ?? layerPath;

    setProcessing(true);
    setError(null);
    setStatus(`Atualizando texto em "${layerName}"...`);

    try {
      await bridge.setTextLayer(layerPath, text);
      setStatus(`Texto atualizado em "${layerName}"!`);
      await updatePreview();
    } catch (err: any) {
      setError(err.message || 'Erro ao atualizar texto');
    } finally {
      setProcessing(false);
    }
  }, []);

  // Export current state as PNG preview
  const updatePreview = useCallback(async () => {
    const bridge = bridgeRef.current;
    if (!bridge) return;

    try {
      const blob = await bridge.exportPng();
      const url = URL.createObjectURL(blob);
      setPreviewUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err: any) {
      console.error('Preview error:', err);
    }
  }, []);

  // Export final PNG
  const handleExport = useCallback(async () => {
    const bridge = bridgeRef.current;
    if (!bridge) return;

    setProcessing(true);
    setStatus('Exportando PNG...');

    try {
      const blob = await bridge.exportPng();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `portrait-export.png`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('PNG exportado!');
    } catch (err: any) {
      setError(err.message || 'Erro ao exportar');
    } finally {
      setProcessing(false);
    }
  }, []);

  // Text layers (for names)
  const textLayers = layers.filter(l =>
    l.kind === 'text' ||
    l.name.toLowerCase().includes('box nome') ||
    l.name.toLowerCase().includes('nome')
  );

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {/* Hidden file inputs */}
      <input
        ref={psdInputRef}
        type="file"
        accept=".psd,.psb"
        className="hidden"
        onChange={e => {
          const f = e.target.files?.[0];
          if (f) handleLoadPsd(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          const f = e.target.files?.[0];
          if (f) handlePlacePortrait(f);
          e.target.value = '';
        }}
      />

      {/* ═══ TOP TOOLBAR ═══ */}
      <div className="rounded-xl border border-border bg-card p-4">
        {/* Status bar */}
        <div className="flex items-center gap-2 mb-4">
          {processing || loading ? (
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
          ) : (
            <div className="w-2 h-2 rounded-full bg-primary" />
          )}
          <span className="text-xs text-muted-foreground">{status}</span>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-lg p-2.5 mb-4">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-xs">{error}</span>
          </div>
        )}

        {/* Controls row */}
        <div className="flex flex-wrap items-start gap-4">
          {/* Template PSD */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Template</span>
            <Button
              onClick={() => psdInputRef.current?.click()}
              disabled={!ready || processing}
              variant={psdLoaded ? 'outline' : 'default'}
              size="sm"
              className="gap-2"
            >
              <Upload className="w-4 h-4" />
              {psdLoaded ? 'Trocar PSD' : 'Carregar PSD'}
            </Button>
          </div>

          {/* Inserir Personagem - single button for both Traçado 1 & 2 */}
          {psdLoaded && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Image className="w-3.5 h-3.5" />
                Inserir Personagem
              </span>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 text-xs"
                disabled={processing}
                onClick={() => imgInputRef.current?.click()}
              >
                <Upload className="w-3.5 h-3.5" />
                Imagem do Portrait
              </Button>
            </div>
          )}

          {/* Text layers - one field per layer */}
          {psdLoaded && textLayers.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5" />
                Nomes / Textos
              </span>
              <div className="flex flex-wrap gap-3">
                {textLayers.map((layer, index) => (
                  <div key={`${layer.fullPath}-${index}`} className="flex items-center gap-1.5">
                    <label className="text-[11px] text-muted-foreground whitespace-nowrap">
                      {layer.name}:
                    </label>
                    <input
                      type="text"
                      value={textValues[layer.fullPath] || ''}
                      onChange={e => setTextValues(prev => ({
                        ...prev,
                        [layer.fullPath]: e.target.value,
                      }))}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          handleSetText(layer.fullPath, textValues[layer.fullPath] || '');
                        }
                      }}
                      placeholder="Nome..."
                      className="h-8 w-32 px-2 rounded-md bg-input border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      disabled={processing || !textValues[layer.fullPath]?.trim()}
                      onClick={() => handleSetText(layer.fullPath, textValues[layer.fullPath] || '')}
                    >
                      Aplicar
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Export */}
          {psdLoaded && (
            <div className="flex flex-col gap-2 ml-auto">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Exportar</span>
              <Button
                onClick={handleExport}
                disabled={processing}
                size="sm"
                className="gap-2"
              >
                <Download className="w-4 h-4" />
                PNG
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* ═══ PREVIEW ═══ */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
          <h3 className="text-sm font-semibold text-foreground">Preview</h3>
          <div className="flex items-center gap-2">
            {psdLoaded && (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-xs"
                disabled={processing}
                onClick={updatePreview}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Atualizar
              </Button>
            )}
          </div>
        </div>
        <div
          className="w-full min-h-[300px] flex items-center justify-center"
          style={{
            background: `repeating-conic-gradient(hsl(var(--muted)) 0% 25%, hsl(var(--background)) 0% 50%) 50% / 16px 16px`,
          }}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Portrait preview"
              className="w-full h-auto max-h-[600px] object-contain"
            />
          ) : (
            <div className="py-20 text-sm text-muted-foreground">
              {psdLoaded ? 'Clique em "Atualizar" para gerar o preview' : 'Carregue um template PSD para começar'}
            </div>
          )}
        </div>
      </div>

      {/* ═══ LAYERS LIST (collapsible) ═══ */}
      {psdLoaded && layers.length > 0 && (
        <details className="rounded-xl border border-border bg-card overflow-hidden">
          <summary className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-muted/30 transition-colors">
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Camadas ({layers.length})
            </span>
          </summary>
          <div className="px-4 pb-4 max-h-[300px] overflow-y-auto space-y-0.5">
            {layers.map((layer, index) => (
              <div
                key={`${layer.fullPath}-${index}`}
                className="flex items-center gap-2 px-2 py-1 rounded text-xs"
              >
                <span className={cn(
                  'w-1.5 h-1.5 rounded-full flex-shrink-0',
                  layer.kind === 'group' ? 'bg-accent' :
                  layer.kind === 'text' ? 'bg-secondary' :
                  'bg-primary'
                )} />
                <span className="text-muted-foreground truncate">
                  {layer.fullPath}
                </span>
                <span className="text-[10px] text-muted-foreground/60 ml-auto flex-shrink-0">
                  {layer.kind}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* ═══ PHOTOPEA IFRAME (collapsible) ═══ */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <button
          onClick={() => setShowPhotopea(prev => !prev)}
          className="w-full flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30 hover:bg-muted/50 transition-colors"
        >
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-2">
            Photopea Editor
            {loading && <Loader2 className="w-3 h-3 animate-spin" />}
          </span>
          {showPhotopea ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
        <iframe
          ref={iframeRef}
          src={getPhotopeaUrl({ theme: 'dark' })}
          className={cn('w-full border-0 transition-all', showPhotopea ? 'h-[500px]' : 'h-0')}
          allow="cross-origin-isolated"
        />
      </div>
    </div>
  );
}

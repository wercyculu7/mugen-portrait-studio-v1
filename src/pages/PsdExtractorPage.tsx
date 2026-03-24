import { useState } from 'react';
import { MugenLayout } from '@/components/MugenLayout';
import { Button } from '@/components/ui/button';
import { Upload, Layers } from 'lucide-react';

export default function PsdExtractorPage() {
  const [result, setResult] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setStatus('Processando PSD (só metadados)... aguarde');
    setResult(null);
    try {
      const { readPsd } = await import('ag-psd');
      const buffer = await file.arrayBuffer();
      const psd = readPsd(new Uint8Array(buffer), {
        skipLayerImageData: true,
        skipCompositeImageData: true,
        skipThumbnail: true,
      });

      type LayerInfo = { name: string; left: number; top: number; width: number; height: number; visible: boolean; opacity: number; type: string };
      type TL = { name: string; left: number; top: number; width: number; height: number; text: string; fontSize: number; fontFamily: string; color: string; justification: string };
      type Bounds = { left: number; top: number; right: number; bottom: number };
      const allLayers: LayerInfo[] = [];
      const textResults: TL[] = [];

      const normalizeOpacity = (value: unknown) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) return 100;
        const pct = value <= 1 ? value * 100 : value <= 255 ? (value / 255) * 100 : value;
        return Math.max(0, Math.min(100, Math.round(pct)));
      };

      const mergeBounds = (items: Array<Bounds | null>): Bounds | null => {
        const valid = items.filter((item): item is Bounds => Boolean(item));
        if (valid.length === 0) return null;
        return valid.reduce((acc, item) => ({
          left: Math.min(acc.left, item.left),
          top: Math.min(acc.top, item.top),
          right: Math.max(acc.right, item.right),
          bottom: Math.max(acc.bottom, item.bottom),
        }));
      };

      const getOwnBounds = (layer: any): Bounds | null => {
        const left = typeof layer.left === 'number' ? layer.left : 0;
        const top = typeof layer.top === 'number' ? layer.top : 0;
        const right = typeof layer.right === 'number' ? layer.right : undefined;
        const bottom = typeof layer.bottom === 'number' ? layer.bottom : undefined;
        if (typeof right === 'number' && typeof bottom === 'number' && right > left && bottom > top) {
          return { left, top, right, bottom };
        }
        if (layer.canvas?.width > 0 && layer.canvas?.height > 0) {
          return { left, top, right: left + layer.canvas.width, bottom: top + layer.canvas.height };
        }
        return null;
      };

      function walk(children: any[] | undefined, depth = 0): Array<Bounds | null> {
        if (!children) return [];
        const results: Array<Bounds | null> = [];
        for (const layer of children) {
          const childBoundsList = walk(layer.children, depth + 1);
          const ownBounds = getOwnBounds(layer);
          const resolvedBounds = ownBounds ?? mergeBounds(childBoundsList);
          const left = resolvedBounds?.left ?? (layer.left ?? 0);
          const top = resolvedBounds?.top ?? (layer.top ?? 0);
          const width = resolvedBounds ? Math.max(0, resolvedBounds.right - resolvedBounds.left) : 0;
          const height = resolvedBounds ? Math.max(0, resolvedBounds.bottom - resolvedBounds.top) : 0;
          const isGroup = !!(layer.children?.length);
          const prefix = '  '.repeat(depth);
          allLayers.push({
            name: `${prefix}${layer.name ?? '(sem nome)'}`,
            left, top, width, height,
            visible: !layer.hidden,
            opacity: normalizeOpacity(layer.opacity),
            type: isGroup ? 'grupo' : (layer.text?.text ? 'texto' : (layer.placedLayer ? 'smart-object' : 'camada')),
          });
          if (layer.text?.text) {
            const style = layer.text.style ?? {};
            const runs = layer.text.styleRuns ?? [];
            const firstRun = runs[0]?.style ?? style;
            const color = firstRun.fillColor ?? firstRun.color ?? style.fillColor ?? style.color;
            const toC = (v: number) => v > 1 ? Math.round(v / 257) : Math.round(v * 255);
            const colorStr = color
              ? `rgb(${toC(color.r ?? color.l ?? 0)}, ${toC(color.g ?? color.a ?? 0)}, ${toC(color.b ?? 0)})`
              : 'branco';
            textResults.push({
              name: layer.name ?? '(sem nome)',
              left, top, width, height,
              text: (layer.text.text ?? '').replace(/\r/g, '\\n').trim(),
              fontSize: firstRun.fontSize ?? style.fontSize ?? 0,
              fontFamily: firstRun.font?.name ?? style.font?.name ?? '?',
              color: colorStr,
              justification: layer.text.paragraphStyle?.justification ?? style.justification ?? 'left',
            });
          }
          results.push(resolvedBounds ?? null);
        }
        return results;
      }

      walk(psd.children);

      const layerLines = allLayers.map(l => {
        const vis = l.visible ? '👁' : '🚫';
        return `${vis} [${l.type}] ${l.name}\n   pos:(${l.left}, ${l.top})  tam:${l.width}×${l.height}  opac:${l.opacity}%`;
      });
      const textLines = textResults.map(t =>
        `"${t.name}" pos:(${t.left}, ${t.top}) ${t.width}×${t.height}\n  texto: "${t.text}"\n  fonte: ${t.fontFamily} ${t.fontSize.toFixed(2)}pt | cor: ${t.color} | align: ${t.justification}`
      );
      const output: string[] = [];
      output.push(`📋 ${allLayers.length} Camadas:\n\n${layerLines.join('\n\n')}`);
      if (textLines.length > 0) output.push(`✏️ ${textResults.length} Textos (detalhe):\n\n${textLines.join('\n\n')}`);
      setResult(output.join('\n\n─────────────────\n\n'));
      setStatus('PSD processado com sucesso!');
    } catch (err: any) {
      setStatus('Erro: ' + (err.message || 'Erro ao processar PSD'));
    }
  };

  return (
    <MugenLayout>
      <div className="p-8 max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Extrair Transformações do PSD</h1>
          <p className="text-muted-foreground mt-1">
            Envie um arquivo PSD para extrair posições, tamanhos e metadados das camadas
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Ferramenta de Extração
            </span>
          </div>
          <div className="p-4 space-y-3">
            <label className="text-[11px] text-muted-foreground font-medium">
              Envie o PSD original para extrair os pontos exatos dos Smart Objects (Traçado, etc.)
            </label>
            <input type="file" accept=".psd" className="hidden" id="psd-extract-input" onChange={handleFile} />
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5 w-full"
              onClick={() => document.getElementById('psd-extract-input')?.click()}
            >
              <Upload className="w-3 h-3" />
              Enviar PSD e Extrair Pontos
            </Button>
            {status && (
              <p className="text-xs text-muted-foreground">{status}</p>
            )}
            {result && (
              <pre className="text-[10px] text-foreground bg-muted/30 rounded-lg p-3 overflow-auto max-h-[60vh] whitespace-pre-wrap font-mono border border-border">
                {result}
              </pre>
            )}
          </div>
        </div>
      </div>
    </MugenLayout>
  );
}

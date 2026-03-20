import { useState } from 'react';
import { ChevronRight, ChevronDown, Eye, EyeOff, Image, FolderOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PsdLayerInfo, PsdInfo } from '@/lib/psdParser';

interface PsdLayerTreeProps {
  psdInfo: PsdInfo;
  visibilityOverrides: Record<string, boolean>;
  onToggleVisibility: (layerId: string, visible: boolean) => void;
}

function LayerItem({
  layer,
  depth = 0,
  visibilityOverrides = {},
  onToggleVisibility,
}: {
  layer: PsdLayerInfo;
  depth?: number;
  visibilityOverrides?: Record<string, boolean>;
  onToggleVisibility?: (layerId: string, visible: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const isGroup = layer.type === 'group';
  const hasChildren = isGroup && layer.children && layer.children.length > 0;
  const isVisible = visibilityOverrides[layer.id] ?? layer.visible;

  return (
    <div>
      <div
        className={cn(
          "flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-muted/50 transition-colors text-sm",
          !isVisible && "opacity-40"
        )}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        {/* Expand toggle */}
        {hasChildren ? (
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-4 h-4 flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>
        ) : (
          <span className="w-4" />
        )}

        {/* Icon */}
        {isGroup ? (
          <FolderOpen className="w-3.5 h-3.5 text-yellow-500 flex-shrink-0" />
        ) : (
          <Image className="w-3.5 h-3.5 text-primary flex-shrink-0" />
        )}

        {/* Name */}
        <span className="text-foreground truncate flex-1">{layer.name}</span>

        {/* Visibility toggle */}
        <button
          onClick={() => onToggleVisibility?.(layer.id, !isVisible)}
          className="flex-shrink-0 hover:text-foreground transition-colors"
        >
          {isVisible ? (
            <Eye className="w-3.5 h-3.5 text-muted-foreground" />
          ) : (
            <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
          )}
        </button>

        {/* Opacity if not 100% */}
        {layer.opacity < 100 && (
          <span className="text-[10px] text-muted-foreground font-mono flex-shrink-0">
            {layer.opacity}%
          </span>
        )}

        {/* Size */}
        {layer.hasImageData && (
          <span className="text-[10px] text-muted-foreground font-mono flex-shrink-0">
            {layer.width}×{layer.height}
          </span>
        )}
      </div>

      {/* Children */}
      {hasChildren && expanded && (
        <div>
          {layer.children!.map((child, i) => (
            <LayerItem
              key={child.id}
              layer={child}
              depth={depth + 1}
              visibilityOverrides={visibilityOverrides}
              onToggleVisibility={onToggleVisibility || (() => {})}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function PsdLayerTree({ psdInfo, visibilityOverrides, onToggleVisibility }: PsdLayerTreeProps) {
  return (
    <div className="space-y-3">
      {/* PSD Info Header */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-muted/30 p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Dimensões</p>
          <p className="text-sm font-mono font-semibold text-foreground">
            {psdInfo.width} × {psdInfo.height}
          </p>
        </div>
        <div className="rounded-lg bg-muted/30 p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Camadas</p>
          <p className="text-sm font-mono font-semibold text-foreground">
            {psdInfo.layerCount}
          </p>
        </div>
        <div className="rounded-lg bg-muted/30 p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Cor</p>
          <p className="text-sm font-mono font-semibold text-foreground">
            {psdInfo.colorMode}
          </p>
        </div>
        <div className="rounded-lg bg-muted/30 p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Bits</p>
          <p className="text-sm font-mono font-semibold text-foreground">
            {psdInfo.bitDepth}-bit
          </p>
        </div>
      </div>

      {/* Layer Tree */}
      <div className="rounded-lg border border-border bg-background/50 max-h-[400px] overflow-y-auto">
        <div className="p-1.5">
          {psdInfo.layers.map((layer) => (
            <LayerItem
              key={layer.id}
              layer={layer}
              visibilityOverrides={visibilityOverrides}
              onToggleVisibility={onToggleVisibility}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

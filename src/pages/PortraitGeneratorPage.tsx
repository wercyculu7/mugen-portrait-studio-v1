import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MugenLayout } from '@/components/MugenLayout';
import { PortraitCompositor } from '@/components/PortraitCompositor';
import { SffProcessor } from '@/components/SffProcessor';
import { getManifest, PORTRAIT_MANIFESTS } from '@/lib/portraitManifest';
import { cn } from '@/lib/utils';

const AVAILABLE_GROUPS = Object.values(PORTRAIT_MANIFESTS);

export default function PortraitGeneratorPage() {
  const [searchParams] = useSearchParams();
  const gameId = searchParams.get('game') ?? undefined;
  const [activeGroupId, setActiveGroupId] = useState(AVAILABLE_GROUPS[0]?.id ?? '9001');
  const manifest = getManifest(activeGroupId);

  return (
    <MugenLayout>
      <div className="p-8 max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Gerador de Portraits</h1>
          <p className="text-muted-foreground mt-1">
            Compositor automático — associe o PNG do personagem, edite textos e exporte
          </p>
        </div>

        {/* Group selector */}
        {AVAILABLE_GROUPS.length > 1 && (
          <div className="flex gap-2 mb-6">
            {AVAILABLE_GROUPS.map(group => (
              <button
                key={group.id}
                onClick={() => setActiveGroupId(group.id)}
                className={cn(
                  'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                  activeGroupId === group.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/30 text-muted-foreground hover:bg-muted/50 border border-border',
                )}
              >
                {group.label}
              </button>
            ))}
          </div>
        )}

        {/* Compositor */}
        {manifest ? (
          <PortraitCompositor manifest={manifest} initialGameId={gameId} />
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
            Manifesto do grupo {activeGroupId} ainda não foi criado
          </div>
        )}

        {/* SFF Injector */}
        <div className="mt-8">
          <SffProcessor />
        </div>
      </div>
    </MugenLayout>
  );
}

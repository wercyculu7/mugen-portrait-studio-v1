import { MugenLayout } from '@/components/MugenLayout';
import { useNavigate } from 'react-router-dom';
import { Image, FileText, Layers, Download, ArrowRight } from 'lucide-react';

const features = [
  {
    icon: Image,
    title: 'Gerador de Portraits',
    description: 'Crie portraits profissionais com template de dois lados. Exporte PNG transparente.',
    path: '/portrait-generator',
    ready: true,
  },
  {
    icon: FileText,
    title: 'Parser de Arquivos',
    description: 'Importe .cns e .def para extrair stats automaticamente.',
    path: '/parser',
    ready: false,
  },
  {
    icon: Layers,
    title: 'Meus Personagens',
    description: 'Gerencie todos os seus personagens com portraits e dados.',
    path: '/characters',
    ready: false,
  },
  {
    icon: Download,
    title: 'Vitrine Pública',
    description: 'Site público para pessoas baixarem seus personagens.',
    path: '/showcase',
    ready: false,
  },
];

export default function MugenHomePage() {
  const navigate = useNavigate();

  return (
    <MugenLayout>
      <div className="p-8">
        {/* Hero */}
        <div className="mb-10">
          <h1 className="text-4xl font-black text-foreground">
            MUGEN <span className="text-primary">Portrait Studio</span>
          </h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Ferramentas para criar, gerenciar e publicar personagens MUGEN
          </p>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.path}
                onClick={() => feature.ready && navigate(feature.path)}
                disabled={!feature.ready}
                className="group rounded-xl border border-border bg-card p-6 text-left transition-all hover:border-primary/30 hover:bg-card/80 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  {feature.ready ? (
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  ) : (
                    <span className="text-[10px] uppercase font-semibold bg-muted text-muted-foreground px-2 py-0.5 rounded">
                      Em breve
                    </span>
                  )}
                </div>
                <h3 className="font-semibold text-foreground mb-1">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </button>
            );
          })}
        </div>
      </div>
    </MugenLayout>
  );
}

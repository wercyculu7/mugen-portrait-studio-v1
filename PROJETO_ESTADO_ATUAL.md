# MUGEN Portrait Generator — Estado Atual do Projeto

> Última atualização: Março 2026
> Para ser importado em uma nova conversa Lovable via GitHub

---

## Resumo

Sistema web (React + Vite + Tailwind + TypeScript) para criação automatizada de portraits de personagens MUGEN. Inclui também um processador de personagens com IA para renomeação, classificação de tipo e geração de movelist.

---

## Rotas / Páginas

| Rota | Componente | Descrição |
|------|-----------|-----------|
| `/` | `MugenHomePage` | Página inicial com navegação |
| `/portrait-generator` | `PortraitGeneratorPage` | Compositor de portraits (principal) |
| `/character-processor` | `CharacterProcessorPage` | Upload ZIP + IA (parser, rename, classify, movelist) |

---

## Gerador de Portraits — Funcionalidades Implementadas ✅

### Motor de Renderização (Canvas HTML5)
- **Manifesto hardcoded** (`src/lib/portraitManifest.ts`): todas as camadas, posições e transformações do PSD estão codificadas — não precisa parsear PSD em runtime
- **Smart Objects**: transformação de perspectiva via matriz 2D (a, b, c, d, tx, ty) extraída dos pontos de transformação do PSD
- **Dois slots de personagem**: Player 1 (esquerda) e Player 2 (direita, espelhado)
- **Alinhamento compartilhado**: zoom, offsetX e offsetY são aplicados igualmente nos dois lados
- **Cover fit**: imagem do personagem preenche o slot sem distorção
- **Inclinação (shear)**: personagem recebe um shear transform automático de ~65% da inclinação do Box do Nome, para acompanhar a perspectiva do card
- **Clipping**: recorte no topo (clipTopY + margem de 15px), sem recorte lateral direito (permite sangria)
- **Overlays 3D**: 6 variantes de overlay (`molde_overlay_01.png` a `06.png`) para criar ilusão de profundidade (um pé dentro, outro fora)

### Camadas de Texto
- **Burst Level**: texto "⚡Burst\nLv 3" com emoji, alinhado na ponta do Box do Nome, renderizado com shear transform matching do Box
- **Lista Status**: "Life = 1000\nPower = 3000\nAttack = 100" com fonte Poppins-SemiBold
- **Ability**: texto livre com fonte MyriadPro-Regular
- **Nome do personagem**: campo no Box do Nome

### Fontes Especiais
- Burst: fonte configurável (atualmente NotoColorEmoji-SVG / Gil Sans Bold 25pt)
- Level number: Poppins Black 40pt
- Status: Poppins-SemiBold 42pt
- Ability: MyriadPro-Regular 42pt
- **Traçado branco**: stroke de 3px nos textos e no ícone de raio

### Exportação
- **PNG full resolution** (3840×1080) via Canvas
- `ctx.imageSmoothingQuality = 'high'` + `imageSmoothingEnabled = true`
- Color space sRGB preservado (sem alteração de saturação)
- Qualidade máxima no `toBlob('image/png')`

### Interface
- **Visualizador com zoom**: começa em 40%, incremento de 20%, fundo xadrez (estilo Photoshop)
- **Modal de alinhamento**: drag-to-pan, sliders de zoom/X/Y, botão Centralizar (com compensação de shear), Resetar, Aplicar
- **Centralização inteligente**: escaneamento do canal alfa para detectar limites reais do conteúdo
- **Seletor de overlay 3D**: 6 opções para escolher qual parte do personagem fica "dentro"
- **Upload de PNG** do personagem + PNGs das camadas do molde

### Armazenamento (Lovable Cloud / Supabase)
- PNGs do molde salvos no Storage bucket
- Alinhamento persistido no manifesto
- Textos editáveis salvos por personagem

---

## Processador de Personagens — Funcionalidades Implementadas ✅

### FASE 1 — Parser de Arquivos MUGEN ✅
- Parser de `.def`, `.cns`, `.cmd` (formato INI-like)
- Extração de stats, golpes, metadados
- Upload via ZIP (jszip)

### FASE 2 — Renomeação com IA ✅
- IA limpa nome do personagem
- Renomeia pasta + .def + campos internos
- Download do ZIP renomeado

### FASE 3 — Classificação de Tipo ✅
- IA analisa golpes e classifica tipo (fire, ice, thunder, etc.)
- 15 tipos com ícones pré-definidos

### FASE 4 — Geração de Movelist ✅
- `movelist.dat` em inglês (formato MUGEN/IKEMEN GO)
- Dados formatados em português para o site

---

## O QUE AINDA FALTA FAZER 🔴

### Gerador de Portraits
1. **Fontes web**: carregar fontes Poppins Black, Gil Sans Bold, MyriadPro-Regular via @font-face (atualmente depende de fontes instaladas no sistema)
2. **Seta vermelha**: smart object "Seta vermelho" — posicionar corretamente com transformação
3. **Logo**: integrar upload/posicionamento do logo nos slots "Fundo do Logo 1/2"
4. **Dificuldade**: sistema de seleção de dificuldade (normal/hard/extreme/god) com indicadores visuais
5. **Espelhamento P2**: verificar se todos os textos e elementos do Player 2 estão espelhados corretamente
6. **Salvar/carregar presets**: salvar configurações completas (textos, overlay, alinhamento) por personagem no banco

### Processador de Personagens (IA)
7. **FASE 5 — Bio automática**: IA gera biografia do personagem
8. **FASE 6 — Lote**: processar múltiplos personagens de uma vez
9. **FASE 7 — Integração Portrait ↔ IA**: dados da IA preenchem automaticamente o portrait
10. **FASE 8 — Site/Vitrine**: página individual por personagem com todos os dados

### Geral
11. **Autenticação**: login/signup para salvar dados por usuário
12. **SFF Processor**: integração com Fighter Factory (atualmente apenas componente placeholder)
13. **Responsividade mobile**: otimizar interface do compositor para telas menores

---

## Arquivos-Chave

| Arquivo | Descrição |
|---------|-----------|
| `src/components/PortraitCompositor.tsx` | Componente principal do compositor (~1750 linhas) |
| `src/lib/portraitCompositor.ts` | Funções de renderização do Canvas (~314 linhas) |
| `src/lib/portraitManifest.ts` | Manifesto hardcoded com todas as camadas (~272 linhas) |
| `src/lib/psdParser.ts` | Parser de PSD (usado para extrair dados iniciais) |
| `src/pages/PortraitGeneratorPage.tsx` | Página do gerador |
| `src/pages/CharacterProcessorPage.tsx` | Página do processador IA |
| `src/components/SffProcessor.tsx` | Componente do processador SFF |
| `MUGEN_AI_SYSTEM_PLAN.md` | Plano detalhado do sistema IA (fases 1-8) |
| `MUGEN_PROJECT_PLAN.md` | Plano geral do projeto |

---

## Decisões Técnicas Importantes

| Decisão | Detalhe |
|---------|---------|
| **Renderização** | Canvas HTML5 puro, sem bibliotecas externas |
| **Manifesto** | Hardcoded em TS (não parseia PSD em runtime) |
| **Transformações** | Matriz 2D extraída dos pontos de Smart Object do PSD |
| **Shear do personagem** | 65% da inclinação do Box do Nome (`-0.1159 * 0.65`) |
| **Centralização** | Alpha-scan + compensação do shear |
| **Exportação** | PNG 3840×1080, sRGB, qualidade máxima |
| **IA** | Lovable AI (Gemini Flash) para processamento de personagens |
| **Storage** | Lovable Cloud (Supabase) para PNGs e dados |
| **Overlays 3D** | 6 PNGs de máscara para efeito de profundidade |

---

## Dependências Principais

- `@webtoon/psd` + `ag-psd` — parser de PSD
- `jszip` — manipulação de ZIPs
- `react-router-dom` — rotas
- `@tanstack/react-query` — data fetching
- `@supabase/supabase-js` — backend
- `lucide-react` — ícones
- Radix UI — componentes de interface

---

## Como Continuar em Nova Conversa

1. Importe o projeto do GitHub
2. Leia este arquivo (`PROJETO_ESTADO_ATUAL.md`) para contexto completo
3. O compositor está em `src/components/PortraitCompositor.tsx` — é o arquivo mais complexo
4. O manifesto em `src/lib/portraitManifest.ts` define todas as camadas e posições
5. Para adicionar novos moldes/templates, edite o manifesto com os dados extraídos do PSD

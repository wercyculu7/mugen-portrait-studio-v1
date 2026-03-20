# Sistema IA para Personagens MUGEN - Planejamento Completo

## Visão Geral
Sistema automatizado que processa pastas de personagens MUGEN via upload ZIP, utilizando parser de texto + IA para extrair, classificar, renomear e documentar personagens automaticamente.

---

## Arquitetura Geral

```
Upload ZIP → Descompacta (jszip) → Parser (.def, .cns, .cmd)
  → IA analisa tudo:
     ├── Nome limpo → Renomeia pasta/def
     ├── Tipo(s) → Associa ícone(s) pré-criados
     ├── Golpes → Gera combos.dat
     └── Bio → Gera descrição (arquivo + site)
  → Reempacota ZIP renomeado pra download
  → Dados salvos no banco pra vitrine/site
```

---

## Fases de Implementação

### FASE 1 — Parser de Arquivos MUGEN ✅ BASE DE TUDO
> Sem IA. Parser puro de texto dos arquivos .def, .cns e .cmd

**Objetivo:** Extrair todas as informações dos arquivos de texto do personagem.

- [ ] Parser do `.def` — extrair campos:
  - `name`, `displayname`, `author`, `versiondate`
  - `pal.defaults`, `intro.storyboard`
  - Seção `[Files]`: `cmd`, `cns`, `st`, `sprite`, `anim`, `sound`
  - Comments/história do personagem (linhas com `;`)
- [ ] Parser do `.cns` — extrair stats:
  - Seção `[Data]`: `life`, `power`, `attack`, `defence`, `fall.defence_up`, `airjuggle`
  - Seção `[Size]`: `xscale`, `yscale`, `ground.back`, `ground.front`, `air.back`, `air.front`, `height`
  - Seção `[Velocity]`: `walk.fwd`, `walk.back`, `run.fwd`, `run.back`, `jump.neu`, `jump.back`, `jump.fwd`
  - Seção `[Movement]`: `airjump.num`, `airjump.height`, `yaccel`, `stand.friction`
- [ ] Parser do `.cmd` — extrair golpes:
  - `[Command]` blocks: `name`, `command`, `time`
  - Tradução de notação: D=↓, F=→, B=←, U=↑, a/b/c/x/y/z = botões
  - Mapeamento comando → nome do golpe
- [ ] Upload de ZIP com pasta do personagem
  - Descompactar com jszip
  - Detectar automaticamente os arquivos (.def, .cns, .cmd)
  - Mostrar resultado do parse na tela
- [ ] Interface de visualização dos dados extraídos

**Tecnologias:** jszip (já instalado), parser de texto puro (regex + split)

---

### FASE 2 — Renomeação Automática com IA
> IA limpa e padroniza o nome do personagem

- [ ] IA recebe o `name`/`displayname` do .def
- [ ] Limpa caracteres especiais, prefixos (WIP_, BETA_, etc.)
- [ ] Traduz nomes em chinês/japonês/coreano se necessário
- [ ] Se não encontrar nome claro, busca online
- [ ] Aplica padrão: `originais-ryukogarcia` (minúsculo, sem espaços)
- [ ] Renomeia dentro do ZIP:
  - Nome da pasta
  - Arquivo .def (o .def precisa ter o mesmo nome da pasta)
  - Campo `name` e `displayname` dentro do .def
- [ ] Permite preview antes de confirmar renomeação
- [ ] Gera ZIP renomeado pra download

**Tecnologias:** Lovable AI (gemini-3-flash-preview), jszip

---

### FASE 3 — Classificação de Tipo / Ability (Ícones)
> IA analisa golpes e identifica o(s) tipo(s) do personagem

- [ ] Set de ícones pré-criados (PNG transparente, mesmo tamanho):

| ID | Emoji | Label | Cor Hex | Descrição |
|----|-------|-------|---------|-----------|
| fire | 🔥 | **Fire** | #FF4500 | Ataques de fogo, explosões, chamas |
| ice | ❄️ | **Ice** | #00BFFF | Ataques de gelo, congelamento |
| thunder | ⚡ | **Thunder** | #FFD700 | Elétrico, raio, descarga |
| wind | 💨 | **Wind** | #90EE90 | Vento, ataques aéreos, tornado |
| aqua | 🌊 | **Aqua** | #1E90FF | Água, maré, tsunami |
| dark | 🌑 | **Dark** | #8B00FF | Trevas, sombrio, demônio |
| light | ✨ | **Light** | #FFFACD | Luz, sagrado, divino |
| necro | 💀 | **Necro** | #9B59B6 | Morte, veneno, maldição |
| blade | 🗡️ | **Blade** | #C0C0C0 | Armas brancas, espadas, lâminas |
| gunner | 🔫 | **Gunner** | #FF6347 | Armas de fogo, projéteis, mísseis |
| brawler | 👊 | **Brawler** | #FF8C00 | Lutador corpo-a-corpo puro |
| psycho | 🧲 | **Psycho** | #DA70D6 | Psíquico, telecinese, magia |
| speed | ⏩ | **Speed** | #00FF7F | Velocidade, rush, combo rápido |
| guard | 🛡️ | **Guard** | #4682B4 | Defensivo, tank, contra-ataque |
| chaos | 🌀 | **Chaos** | #FF00AC | Imprevisível, random, multi-tipo |

- [ ] IA analisa:
  - Nomes dos golpes no .cmd (ex: "Fire Ball" → fire)
  - Nome do personagem (ex: "Sub-Zero" → ice)
  - Contexto geral dos comandos
- [ ] Se IA não tiver certeza, busca online pelo personagem
- [ ] Personagem pode ter até 2 tipos (primário + secundário)
- [ ] Resultado salvo no banco + exibido no portrait e no site
- [ ] No card/portrait: apenas ícone + nome curto (sem label "Ability:")

**Tecnologias:** Lovable AI, ícones gerados via imagegen

---

### FASE 4 — Extração de Movelist (movelist.dat)
> IA formata a lista de golpes em dois formatos: arquivo in-game (EN) e dados pro site (PT-BR)

#### 4A — movelist.dat (in-game, INGLÊS)

Arquivo de texto que aparece dentro do jogo MUGEN/IKEMEN GO.

**Formato do arquivo:**
```
<#f0f000>:CHARACTER NAME:</>

Author: [autor]

Colabs: [colaboradores]

<#f0f000>:Description:</>

[descrição curta do personagem em inglês]

<#f0f000>:Controls:</>

Light Punch         ^X
Strong Punch        ^Y
Light Kick          ^A
Strong Kick         ^B
Special 1           ^C
Special 2           ^Z

<#f0f000>:Basic Movements:</>

Jump                _U
Dash Forward        _F_F
Block               _B

<#f0f000>:Basic Attacks:</>

[nome do golpe]     [notação]

<#f0f000>:Special Attacks:</>

[nome do golpe]     [notação]

<#f0f000>:Super Moves:</>

[nome do golpe]     [notação]

<#f0f000>:Extra Techniques:</>

[nome do golpe]     [notação]

<#f0f000>:Extras:</>

Taunt               Start
Grab                ^C
[transformações etc]



- End of Commands -
```

**Notação do movelist.dat (estilo emulador):**

| Símbolo | Significado |
|---------|-------------|
| `_U` | Up |
| `_D` | Down |
| `_F` | Forward |
| `_B` | Back |
| `_QCF` | Quarter Circle Forward (↓↘→) |
| `_QCB` | Quarter Circle Back (↓↙←) |
| `_DSF` | Dragon Punch / Shoryuken (→↓↘) |
| `^X` | Botão X (Light Punch) |
| `^Y` | Botão Y (Strong Punch) |
| `^A` | Botão A (Light Kick) |
| `^B` | Botão B (Strong Kick) |
| `^C` | Botão C (Special 1) |
| `^Z` | Botão Z (Special 2) |
| `^X+^Y` | Botões simultâneos |
| `(air)` | Executar no ar |

**Regras:**
- Títulos em amarelo com `<#f0f000>:Titulo:</>`
- Tudo em **INGLÊS**
- Espaçamento no final pra não colar na tela
- Linha "- End of Commands -" no final com espaço antes

#### 4B — Dados pra vitrine/site (PORTUGUÊS)

- Mesmos dados do movelist.dat mas traduzidos pra PT-BR
- Usa setas Unicode (↓↘→) ao invés de notação de emulador
- Categorizado com emojis (⚔️ 💥 ⚡ 🔥)
- Formato HTML/componente pra renderizar no site (Fase 8)

#### Implementação

- [ ] IA lê os `[Command]` do .cmd
- [ ] Traduz notação MUGEN pra dois formatos:
  - movelist.dat: `_QCF ^X` (emulador, inglês)
  - site: `↓↘→ + Soco Fraco` (setas Unicode, português)
- [ ] Categoriza golpes: Básicos, Especiais, Supers, Extras
- [ ] Gera arquivo `movelist.dat` dentro do ZIP do personagem
- [ ] Salva dados formatados no banco pra vitrine (Fase 8)

**Tecnologias:** Lovable AI, parser de texto

---

### FASE 5 — Bio e Descrição Automática
> IA gera biografia e descrição do personagem

- [ ] IA lê comments/info do .def (linhas com `;`)
- [ ] Se não encontrar, busca online pelo nome do personagem
- [ ] Gera:
  - Bio curta (1-2 parágrafos)
  - Ficha técnica (stats formatados do .cns)
  - Descrição dos poderes (baseada na classificação de tipo)
  - Créditos (autor extraído do .def)
- [ ] Salva no banco + arquivo dentro da pasta
- [ ] Mesma bio usada no site/vitrine

**Tecnologias:** Lovable AI, possível Firecrawl pra busca online

---

### FASE 6 — Processamento em Lote
> Upload de múltiplos personagens de uma vez

- [ ] Upload de ZIP com várias pastas de personagens
- [ ] Detecção automática de cada personagem dentro do ZIP
- [ ] Pipeline: parse → IA → renomeia → classifica → documenta
- [ ] Fila de processamento com progresso visual
- [ ] Preview de todos os resultados antes de confirmar
- [ ] Download do ZIP final com tudo renomeado e documentado

---

### FASE 7 — Integração com Portrait Generator
> Conectar os dados da IA com o gerador de portraits

- [ ] Ícones de tipo aparecem automaticamente no portrait
- [ ] Nome limpo preenchido nos campos de texto
- [ ] Stats do .cns formatados e exibidos
- [ ] Bio disponível pra sobreposição ou card

---

### FASE 8 — Site/Vitrine
> Página individual pra cada personagem

Template baseado no modelo real do OGGY (Ryuko). Seções obrigatórias:

- [ ] **Header do Personagem:**
  - Nome (🐉 emoji + nome limpo)
  - Autor, Colaboradores, Data de lançamento, Versão
  - Plataforma (WinMUGEN / IKEMEN GO / etc.)
  - Contato do autor, Site oficial (extraídos do .def ou buscados online)

- [ ] **Instalação:**
  - Instruções padrão: "Extraia em: chars/[slug]"
  - "Edite o select.def e adicione: [slug]"
  - "Para cenário: [slug], stages/[nome].def"

- [ ] **Sobre o Personagem:**
  - Bio gerada pela IA (Fase 5) — 1-2 parágrafos descritivos
  - Estilo de luta, destaques, características únicas

- [ ] **Botões Utilizados:**
  - Mapeamento dos 6 botões (A/B/C/X/Y/Z + U/Start/←/→)
  - Extraído do .cmd ou inferido pela IA

- [ ] **Golpes — Categorizados com emojis:**
  - ⚔️ Golpes Básicos (KFM / normais)
  - 💥 Golpes Especiais
  - ⚡ Super Moves
  - 🔥 Técnicas Adicionais (separadas por parte se necessário)
  - ⚙️ Técnicas por [Colaborador] (se houver)
  - Formato: `Nome do Golpe` + `notação com setas` (↓↘→ + X)

- [ ] **Inteligência Artificial:**
  - Créditos do criador da IA
  - Descrição breve do comportamento

- [ ] **EX Motions e Counters:**
  - Recovery, Defesa, Esquiva

- [ ] **Extras:**
  - Agarrões, Provocações, Transformações

- [ ] **Paletas de Cores:**
  - Lista com botão + nome da cor (ex: "X - Vermelho Original")

- [ ] **Atualizações e Melhorias:**
  - Lista bullet dos destaques da versão

- [ ] **Curiosidades:**
  - Fatos interessantes sobre o personagem

- [ ] **Créditos/Footer:**
  - "Obrigado por jogar!" + © Autor ©

- [ ] **Idioma:**
  - Site em **português brasileiro**
  - movelist.dat (dentro do jogo) em **inglês**

- [ ] Geração automática a partir dos dados do banco
- [ ] Publicação com um clique

---

## Decisões Técnicas

| Decisão | Escolha | Motivo |
|---------|---------|--------|
| Upload | ZIP | Mantém estrutura de pastas, um único upload |
| IA | Lovable AI (Gemini Flash) | Já configurada, sem API key extra |
| Ícones de tipo | Pré-criados fixos | Consistência visual, performance |
| Padrão de nome | `originais-ryukogarcia` | Minúsculo, sem espaços, sem especiais |
| Parser | Regex + split (sem IA) | Formato INI-like simples, IA desnecessária |
| Busca online | Lovable AI + contexto | Pra nomes/bios que não estão nos arquivos |

---

## Status

- 🟢 **FASE 1** — ✅ Implementada (parser + página de processamento)
- 🟢 **FASE 2** — ✅ Implementada (renomeação automática com IA + download ZIP renomeado)
- 🟢 **FASE 3** — ✅ Implementada (classificação de tipo com IA)
- 🟢 **FASE 4** — ✅ Implementada (geração de movelist.dat EN + dados site PT-BR)
- ⚪ FASE 5 — Planejada
- ⚪ FASE 6 — Planejada
- ⚪ FASE 7 — Planejada
- ⚪ FASE 8 — Planejada

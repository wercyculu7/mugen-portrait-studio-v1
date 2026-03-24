

## Diagnóstico

O problema real é simples: **as Edge Functions no Supabase não estão sendo redeployadas**. O código no repositório está correto (v6.0), mas o servidor continua rodando uma versão antiga que usa LLM para decidir o nome e inventa golpes.

Cada vez que editamos as Edge Functions aqui, as mudanças ficam só no código-fonte. O Supabase precisa de um deploy separado para atualizar as funções em produção.

## Solução: Mover toda a lógica determinística para o CLIENT-SIDE

Em vez de depender de Edge Functions que não fazem deploy, vamos rodar a lógica **direto no navegador do usuário**. Isso elimina completamente o problema de deploy.

### O que muda

| Funcionalidade | Antes (Edge Function) | Depois (Client-side) |
|---|---|---|
| **Nome do personagem** | LLM decide (e erra) | Código determinístico no browser: pega do `.def` (name/displayname), pasta, copyright `©©`, author |
| **knownAs** | LLM decide (e confunde) | Extrai dos arquivos locais primeiro; se não achar, chama Edge Function só para busca web |
| **Movelist** | LLM inventa golpes | Parser determinístico no browser: lê README/TXT procurando seções "Golpes Especiais", "Hypers", etc. Se não achar documentação, usa nomes técnicos do .cmd |
| **Classificação (tipo)** | Edge Function (LLM) | Mantém na Edge Function - aqui o LLM funciona bem |
| **Dificuldade** | Edge Function (LLM) | Mantém na Edge Function - aqui o LLM funciona bem |

### Arquivos a criar/editar

1. **`src/lib/characterIdentity.ts`** (NOVO) - Lógica de extração de nome determinística:
   - Lê `.def` → `name`, `displayname`
   - Lê pasta → nome da pasta
   - Lê TODOS os arquivos de documentação → copyright `©©Nome©©`, caminhos `chars/Nome`, campo Author
   - Sistema de pontuação: copyright (10pts), author (9pts), pasta (6pts), displayname (5pts)
   - `knownAs`: busca "conhecido como", "known as", "aka" nos arquivos
   - Filtro de lixo: ignora "Fighter Factory", "Personagem Original", nomes de ferramentas

2. **`src/lib/movelistExtractor.ts`** (NOVO) - Parser de movelist determinístico:
   - Lê TODOS os `documentationFiles` procurando seções: "Golpes Especiais", "Special Attacks", "Hypers", "Super Moves"
   - Detecta nomes de golpes vs comandos (D, DF, F+X)
   - Se não achar documentação → usa nomes do `.cmd` como fallback técnico
   - NUNCA inventa nomes
   - Formata com setas (↓, ↘, →)

3. **`src/contexts/StagingContext.tsx`** (EDITAR) - Substituir chamadas às Edge Functions:
   - `runAIRename` → usa `characterIdentity.ts` localmente, só chama Edge Function para busca web do `knownAs` se necessário
   - Adicionar `runLocalMovelist` → usa `movelistExtractor.ts` sem Edge Function
   - Manter `runAIClassify` e dificuldade como estão (Edge Functions)

4. **`src/components/MovelistPanel.tsx`** (EDITAR) - Chamar extração local em vez de Edge Function

### Por que vai funcionar desta vez

- **Zero dependência de deploy** para nome e movelist
- **Zero LLM** para nome e movelist - é código puro, determinístico
- O parser já tem acesso a `documentationFiles` (todos os TXT, README, NFO, DEF) porque o `mugenParser.ts` já lê tudo do ZIP
- Funciona para QUALQUER personagem, não só o Scaner


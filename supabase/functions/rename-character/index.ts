import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type DocumentationFile = { name: string; content: string };

function trim(value: string | undefined, max = 4000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function collectOutputText(data: any) {
  const texts: string[] = [];
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const c of item.content || []) {
      if (c?.type === "output_text" && c.text) texts.push(c.text);
    }
  }
  return texts.join("\n\n").trim();
}

/** Pre-extract strong name candidates from local data before sending to AI */
function extractNameCandidates(params: {
  name?: string;
  displayname?: string;
  author?: string;
  folderName?: string;
  comments?: string[];
  docs: DocumentationFile[];
}): string {
  const candidates: string[] = [];
  const { name, displayname, author, folderName, comments, docs } = params;

  // 1. Field "name" from .def (strip prefix patterns)
  if (name) {
    const cleaned = name.replace(/^(originals?-|chars?-|mugen-)/i, "").replace(/['"]/g, "").trim();
    if (cleaned) candidates.push(`[campo name do .def] "${cleaned}"`);
  }

  // 2. Field "displayname" from .def
  if (displayname && displayname.trim()) {
    candidates.push(`[campo displayname do .def] "${displayname.trim()}"`);
  }

  // 3. Author field — often contains character name
  if (author) {
    // Pattern: "CharName(AuthorReal)" or "CharName - AuthorReal"
    const parenMatch = author.match(/^([^(]+)\(/);
    if (parenMatch) candidates.push(`[nome antes do parêntese no author] "${parenMatch[1].trim()}"`);
    const dashMatch = author.match(/^([^-–]+)[-–]/);
    if (dashMatch) candidates.push(`[nome antes do traço no author] "${dashMatch[1].trim()}"`);
  }

  // 4. Installation path in docs — "chars/XXX" or "descompacte em chars/XXX"
  const allDocsText = docs.map(d => d.content).join("\n");
  const installMatch = allDocsText.match(/chars[/\\]([A-Za-z0-9_-]+)/i);
  if (installMatch) candidates.push(`[caminho de instalação chars/] "${installMatch[1]}"`);

  // 5. Copyright line — ©©Name©© or (c)Name
  const copyrightMatch = allDocsText.match(/©©\s*([^©]+?)\s*©©/);
  if (copyrightMatch) candidates.push(`[linha de copyright ©©] "${copyrightMatch[1].trim()}"`);

  // 6. Story/enredo mentions — "NomePrincipal é jogado" / "NomePrincipal procura"
  const storyMatch = allDocsText.match(/\b([A-Z][a-záéíóúâêîôûãõç]+(?:\s+[A-Z][a-záéíóúâêîôûãõç]+)*)\s+(?:é\s|procura\s|luta\s|vive\s|mora\s|nasceu\s|foi\s|tem\s|possui\s)/);
  if (storyMatch) candidates.push(`[menção no enredo] "${storyMatch[1].trim()}"`);

  // 7. ASCII art / header title lines — look for centered text after decorative lines
  const headerMatch = allDocsText.match(/[-=_.]{3,}\s*\n\s*([A-Za-z][A-Za-z0-9 _-]{2,30})\s*\n/);
  if (headerMatch) {
    const hName = headerMatch[1].trim();
    if (!/^(golpes|hypers|cores|enredo|instalação|especiais|motions|versão|version|character)/i.test(hName)) {
      candidates.push(`[título no cabeçalho do doc] "${hName}"`);
    }
  }

  // 8. Comments from .def — first non-empty comment often has alias
  if (comments?.length) {
    const aliasComments = comments
      .filter(c => c.trim().length > 1 && c.trim().length < 60)
      .filter(c => !/^\*|^-|^=|^http|^Created|^Fighter|virtuallt/i.test(c.trim()))
      .slice(0, 5);
    if (aliasComments.length > 0) {
      candidates.push(`[comentários do .def] ${aliasComments.map(c => `"${c.trim()}"`).join(", ")}`);
    }
  }

  // 9. Folder name (last resort)
  if (folderName) {
    const cleaned = folderName.replace(/^(originals?-|chars?-)/i, "");
    candidates.push(`[nome da pasta] "${cleaned}"`);
  }

  return candidates.join("\n");
}

async function runWebResearch(apiKey: string, candidates: string, context: { name?: string; displayname?: string; author?: string; folderName?: string }) {
  // Build multiple search queries for better results
  const nameHints = [context.name, context.displayname, context.folderName]
    .filter(Boolean)
    .map((v: string) => v.replace(/^originals?-/i, "").replace(/['"]/g, ""))
    .filter(v => v.length > 2);

  const uniqueHints = [...new Set(nameHints)].slice(0, 3);
  const searchQueries = uniqueHints.map(h => `"${h}" MUGEN character`).join(" OR ");
  const authorQuery = context.author ? ` author "${context.author.split("(")[0].split("-")[0].trim()}"` : "";

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      input: `Pesquise na web informações sobre este personagem MUGEN. Preciso saber:
1. Qual é o NOME REAL do personagem (não o alias/título/projeto)?
2. É um personagem original ou de alguma franquia existente?
3. Quem é o autor real?
4. Existe site oficial?

Consultas sugeridas: ${searchQueries}${authorQuery}

Candidatos de nome extraídos dos arquivos locais:
${candidates}

Responda em português brasileiro, de forma objetiva. Diga claramente qual é o nome do personagem e por quê.`,
      tools: [{ type: "web_search" }],
    }),
  });

  if (!response.ok) {
    console.error("web search error:", response.status, await response.text());
    return "Pesquisa web indisponível.";
  }

  const data = await response.json();
  return trim(collectOutputText(data), 6000) || "Pesquisa web sem resultados úteis.";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const docs = (documentationFiles || []) as DocumentationFile[];
    const docsText = docs
      .slice(0, 8)
      .map((doc) => `### ${doc.name}\n${trim(doc.content, 5000)}`)
      .join("\n\n");

    // Pre-extract name candidates with evidence
    const candidates = extractNameCandidates({ name, displayname, author, folderName, comments, docs });

    // Always do web search for better accuracy
    const webResearch = await runWebResearch(OPENAI_API_KEY, candidates, { name, displayname, author, folderName });

    const systemPrompt = `Você é um especialista em identificação de personagens MUGEN. Sua tarefa é determinar o NOME REAL do personagem com base em evidências concretas.

## MÉTODO DE IDENTIFICAÇÃO (siga na ordem)

### Passo 1: Extraia candidatos de nome
Analise TODAS as fontes abaixo e liste cada candidato de nome com sua evidência:

**Fontes de ALTA confiança (peso 3):**
- Campo "Author" do .def → frequentemente o formato é "NomePersonagem(NomeAutor)" ou "NomePersonagem - NomeAutor"
- Caminho de instalação → "chars/NomePersonagem" ou "descompacte em chars/NomePersonagem"  
- Copyright → ©©NomePersonagem©© 
- Enredo/história → "NomePersonagem é jogado do seu mundo..." / "NomePersonagem procura..."

**Fontes de MÉDIA confiança (peso 2):**
- Campo "name" do .def (limpo, sem prefixos como "originals-")
- Campo "displayname" do .def (se preenchido)
- Pesquisa web confirmando o nome

**Fontes de BAIXA confiança (peso 1):**
- Nomes artísticos em ASCII art ou títulos decorativos
- Comentários do .def (podem ser aliases/títulos do PROJETO, não do personagem)

### Passo 2: Elimine confusões comuns
- **NUNCA** confunda nome do PROJETO/EQUIPE com nome do PERSONAGEM
  Exemplo: "CrivonMugen" é o nome do projeto/equipe do autor, NÃO do personagem
- **NUNCA** confunda ALIAS/TÍTULO com nome do personagem
  Exemplo: "Crivon Hero" pode ser o título/apelido, mas "Scaner" é o nome real se todas as evidências fortes apontam para "Scaner"
- Comentários no topo do .def como ";NomeAlias" geralmente são ALIAS, não o nome principal
- Nomes em ASCII art decorativo são frequentemente ALIAS ou TÍTULOS

### Passo 3: Vote e decida
- Some os pesos de cada candidato
- O candidato com maior pontuação total é o displayName
- Candidatos que aparecem como títulos/aliases vão para knownAs

## REGRAS DE SAÍDA

1. **displayName**: APENAS o nome real do personagem, capitalizado (ex: "Scaner", "Ryuko Robo"). 
   - Se o nome real aparecer em Author como "Scaner(Lincoln...)", o displayName é "Scaner"
   - Se aparecer em chars/Scaner-EX, o displayName é "Scaner"
   - NUNCA coloque alias, título de projeto ou "conhecido como" aqui

2. **knownAs**: O título/apelido/alias épico do personagem.
   - Busque nos comentários do .def (ex: ";Crivon Hero"), no ASCII art, ou em títulos decorativos
   - Se não encontrar nenhum alias, INVENTE um título épico baseado nos poderes e estilo do personagem
   - Exemplos: "Crivon Hero", "O Guardião das Águas", "Lâmina Sombria"

3. **slug**: minúsculo, sem espaços. Nome+sobrenome COLADOS (ex: "scaner", "ryukorobo"). Hífen APENAS para separar prefixo de slug.

4. **folderName**: prefixo-slug (ex: "originais-scaner"). Nome COLADO no slug.

5. **franchise**: franquia real ou "original" para personagens originais

6. **reasoning**: em português brasileiro, explique quais evidências usou e por que escolheu esse nome. Liste os candidatos encontrados e suas pontuações.

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `Identifique o nome real deste personagem MUGEN:

═══════════════════════════════════════
METADADOS DO .DEF
═══════════════════════════════════════
- Campo name: "${name || "vazio"}"
- Campo displayname: "${displayname || "vazio"}"
- Autor: "${author || "não informado"}"
- Nome da pasta: "${folderName || "não informado"}"
- Comentários do .def: ${(comments || []).slice(0, 20).join(" | ") || "nenhum"}

═══════════════════════════════════════
CANDIDATOS PRÉ-EXTRAÍDOS (com fonte)
═══════════════════════════════════════
${candidates || "Nenhum candidato pré-extraído."}

═══════════════════════════════════════
NOMES DOS GOLPES (.cmd)
═══════════════════════════════════════
${(moveNames || []).slice(0, 30).join(", ") || "nenhum"}

═══════════════════════════════════════
DOCUMENTAÇÃO LOCAL (README, TXT, etc.)
═══════════════════════════════════════
${docsText || "Nenhuma documentação local encontrada."}

═══════════════════════════════════════
PESQUISA WEB
═══════════════════════════════════════
${webResearch}

Siga o método de identificação: extraia candidatos → pontue evidências → determine displayName e knownAs separadamente.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_character_name",
              description: "Define o nome identificado do personagem MUGEN com base nas evidências analisadas",
              parameters: {
                type: "object",
                properties: {
                  displayName: {
                    type: "string",
                    description: "Nome REAL do personagem, limpo e capitalizado. Baseado nas evidências de maior peso (Author, chars/, copyright, enredo). Ex: 'Scaner', 'Ryuko Robo'. NUNCA colocar alias ou título aqui.",
                  },
                  knownAs: {
                    type: "string",
                    description: "Alias, título ou apelido épico do personagem. Extraído de comentários do .def, ASCII art, ou inventado se não encontrado. Ex: 'Crivon Hero', 'O Guardião das Águas'.",
                  },
                  slug: {
                    type: "string",
                    description: "Slug minúsculo do nome real. Nome+sobrenome COLADOS sem hífen. Ex: 'scaner', 'ryukorobo', 'shadowblade'.",
                  },
                  folderName: {
                    type: "string",
                    description: "Nome final da pasta: prefixo-slug. Ex: 'originais-scaner'. Slug COLADO.",
                  },
                  franchise: {
                    type: "string",
                    description: "Franquia real (ex: 'street-fighter', 'king-of-fighters') ou 'original' para personagens originais.",
                  },
                  confidence: {
                    type: "number",
                    description: "Nível de confiança de 0 a 100 na identificação.",
                  },
                  reasoning: {
                    type: "string",
                    description: "Explicação detalhada em português brasileiro. Liste os candidatos encontrados, suas fontes, pesos e por que o nome escolhido venceu. Explique também de onde veio o knownAs.",
                  },
                },
                required: ["displayName", "knownAs", "slug", "folderName", "franchise", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_name" } },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("rename-character AI error:", response.status, errorText);
      throw new Error("Erro no gateway de IA");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("Sem resposta estruturada da IA");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rename-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

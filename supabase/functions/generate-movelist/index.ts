import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type CommandEntry = {
  name: string;
  command: string;
  commandReadable?: string;
};

type DocumentationFile = {
  name: string;
  content: string;
};

function trimText(value: string | undefined, max = 4000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function escapeHtml(value: string | undefined) {
  return (value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
}

function collectOutputText(data: any) {
  const texts: string[] = [];
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const content of item.content || []) {
      if (content?.type === "output_text" && content.text) {
        texts.push(content.text);
      }
    }
  }
  return texts.join("\n\n").trim();
}

function collectCitationUrls(data: any) {
  const urls = new Set<string>();
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const content of item.content || []) {
      for (const annotation of content?.annotations || []) {
        if (annotation?.type === "url_citation" && annotation.url) {
          urls.add(annotation.url);
        }
      }
    }
  }
  return Array.from(urls);
}

function needsWebResearch(input: { versiondate?: string; comments?: string[]; documentationFiles?: DocumentationFile[]; defFields?: Record<string, string> }) {
  const docsLength = (input.documentationFiles || []).reduce((sum, doc) => sum + (doc.content?.length || 0), 0);
  const combined = [
    input.versiondate || "",
    ...(input.comments || []),
    ...Object.values(input.defFields || {}),
    ...(input.documentationFiles || []).map((doc) => doc.content || ""),
  ].join(" ").toLowerCase();

  const hasUsefulUrl = combined.includes("http://") || combined.includes("https://") || combined.includes("www.");
  const hasVersion = !!input.versiondate || /(version|versão|ver\.|release|lançamento)/i.test(combined);

  return docsLength < 600 || !hasUsefulUrl || !hasVersion;
}

async function runWebResearch(apiKey: string, context: { displayname?: string; name?: string; author?: string; folderName?: string }) {
  const query = [
    context.displayname || context.name || context.folderName || "",
    context.author || "",
    "MUGEN character official site release version",
  ].filter(Boolean).join(" ");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      input: `Pesquise na web informações reais e úteis sobre este personagem MUGEN. Busque nome correto, autor, data de lançamento, versão, plataformas compatíveis, site oficial do autor/projeto e uma descrição factual do personagem.\n\nConsulta base: ${query}\n\nResponda em português brasileiro, separando os pontos importantes em linhas curtas.`,
      tools: [{ type: "web_search" }],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("generate-movelist web search error:", response.status, errorText);
    return { summary: "Pesquisa web indisponível.", citationUrls: [] as string[] };
  }

  const data = await response.json();
  return {
    summary: trimText(collectOutputText(data), 9000) || "Pesquisa web sem resultados úteis.",
    citationUrls: collectCitationUrls(data),
  };
}

function buildFallbackHtml(input: {
  displayname?: string;
  name?: string;
  author?: string;
  versiondate?: string;
  folderName?: string;
  commands?: CommandEntry[];
}) {
  const title = input.displayname || input.name || input.folderName || "Personagem";
  const author = input.author || "Não informado";
  const version = input.versiondate || "Não informado";
  const folder = input.folderName || "personagem";
  const commands = (input.commands || []).slice(0, 12);

  const movesHtml = commands.length
    ? commands.map((command) => `<strong>${escapeHtml(command.name)}</strong><br>${escapeHtml(command.commandReadable || command.command)}<br><br>`).join("\n")
    : "Nenhum golpe identificado automaticamente.<br><br>";

  return `<br><br>👤 <strong>Personagem: ${escapeHtml(title)}</strong><br>
<strong>Autor:</strong> ${escapeHtml(author)}<br>
<strong>Lançamento:</strong> Não informado<br>
<strong>Versão:</strong> ${escapeHtml(version)}<br>
<strong>Plataforma:</strong> MUGEN / IKEMEN<br>
<strong>Site oficial:</strong> Não informado<br>
<br><strong>🎮 Instalação</strong><br>
Extraia em: chars/${escapeHtml(folder)}<br>
Edite o select.def e adicione: ${escapeHtml(folder)}<br>
Para cenário: ${escapeHtml(folder)}, stages/[nome do cenário].def<br>
<br><strong>📖 Sobre o Personagem</strong><br>
Descrição automática preliminar. Revise este texto após a análise completa da IA.<br><br>
<strong>🕹️ Controles</strong><br>
X - Soco Fraco<br>
Y - Soco Forte<br>
Z - Técnica 1<br>
A - Chute Fraco<br>
B - Chute Forte<br>
C - Técnica 2<br>
<br><strong>⚔️ Golpes Especiais</strong><br>
${movesHtml}<strong>💥 Hypers (Nível 1 - 1000 poder)</strong><br>
Não identificado.<br><br>
<strong>⚡ Hypers (Nível 2 - 2000 poder)</strong><br>
Não identificado.<br><br>
<strong>🚀 Hypers (Nível 3 - 3000 poder)</strong><br>
Não identificado.<br><br>
<strong>🔁 EX Motions e Counters</strong><br>
Não identificado.<br><br>
<strong>👟 Extras</strong><br>
Não identificado.<br><br>
<strong>🎨 Paletas de Cores</strong><br>
Não informado.<br><br>
<strong>✅ Atualizações e Melhorias</strong><br>
• Conteúdo preliminar gerado automaticamente<br><br>
<strong>🧪 Curiosidades Técnicas</strong><br>
• Revise manualmente para confirmar dados históricos<br><br>
Obrigado por jogar!<br>
©© ${escapeHtml(author)} ©©`;
}

function buildFallbackResult(input: {
  displayname?: string;
  name?: string;
  author?: string;
  versiondate?: string;
  folderName?: string;
  commands?: CommandEntry[];
  webLinks?: string[];
}) {
  const title = input.displayname || input.name || input.folderName || "Personagem";
  const folder = input.folderName || "personagem";
  const moveEntries = (input.commands || []).slice(0, 12).map((command) => ({
    name: command.name,
    input: command.commandReadable || command.command,
  }));

  const movelistDat = [`<#f0f000>:CHARACTER NAME: ${String(title).toUpperCase()}</>`, `<#ffffff>:Author: ${input.author || "Unknown"}</>`, "", ...moveEntries.map((move) => `${move.name}    ${move.input}`)].join("\n");

  return {
    movelistDat,
    siteData: {
      icon: "👤",
      title,
      author: input.author || "Não informado",
      releaseDate: "Não informado",
      version: input.versiondate || "Não informado",
      platforms: ["MUGEN", "IKEMEN"],
      officialSite: input.webLinks?.[0] || "Não informado",
      installFolder: `chars/${folder}`,
      selectDefEntry: folder,
      stageExample: `${folder}, stages/[nome do cenário].def`,
      about: "Descrição automática preliminar. Revise com a versão completa da IA.",
      controls: [
        { name: "Soco Fraco", input: "X" },
        { name: "Soco Forte", input: "Y" },
        { name: "Técnica 1", input: "Z" },
        { name: "Chute Fraco", input: "A" },
        { name: "Chute Forte", input: "B" },
        { name: "Técnica 2", input: "C" },
      ],
      specialAttacks: moveEntries,
      hyperMovesLevel1: [],
      hyperMovesLevel2: [],
      hyperMovesLevel3: [],
      exMotionsAndCounters: [],
      extras: [],
      palettes: [],
      updates: [],
      trivia: [],
      thanksMessage: "Obrigado por jogar!",
      footer: `©© ${input.author || "Autor"} ©©`,
      sourceLinks: input.webLinks || [],
      html: buildFallbackHtml(input),
    },
    confidence: 45,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      name,
      displayname,
      author,
      folderName,
      comments,
      commands,
      versiondate,
      documentationFiles,
      defFields,
    } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const normalizedCommands = (commands || []) as CommandEntry[];
    const normalizedDocs = ((documentationFiles || []) as DocumentationFile[]).slice(0, 10);
    const docsStr = normalizedDocs.length
      ? normalizedDocs.map((doc) => `### ${doc.name}\n${trimText(doc.content, 9000)}`).join("\n\n")
      : "Nenhum documento auxiliar encontrado.";
    const defFieldsStr = defFields && typeof defFields === "object"
      ? Object.entries(defFields).map(([key, value]) => `${key}: ${value}`).join("\n")
      : "Nenhum campo extra do DEF informado.";
    const commandsStr = normalizedCommands.map((command) => `${command.name}: ${command.command} (legível: ${command.commandReadable || command.command})`).join("\n") || "none";

    const webResearch = needsWebResearch({ versiondate, comments, documentationFiles: normalizedDocs, defFields })
      ? await runWebResearch(OPENAI_API_KEY, { displayname, name, author, folderName })
      : { summary: "Pesquisa web não necessária; documentação local suficiente.", citationUrls: [] as string[] };

    const systemPrompt = `Você é um especialista em personagens MUGEN e deve gerar DOIS artefatos diferentes para o mesmo personagem:

1. movelist.dat (em INGLÊS, formato in-game, compacto)
2. descrição do SITE (em PORTUGUÊS BRASILEIRO, formato HTML com <br>, <strong> e <a>)

REGRAS CRÍTICAS:
- O conteúdo do SITE NÃO é um movelist resumido.
- O SITE deve seguir a estrutura editorial fornecida pelo usuário, com metadados, instalação, texto sobre o personagem, controles, golpes, hypers por nível, extras, paletas, melhorias, curiosidades e fechamento.
- Use PRIORIDADE MÁXIMA para documentos da pasta. Se faltar dado, use a pesquisa web complementar já fornecida no prompt.
- Quando faltar algum dado mesmo após isso, use fallback seguro como "Não informado". Nunca invente site oficial, data exata ou versão exata sem base.
- O bloco HTML do SITE deve vir pronto para colar no site, com quebras <br> e títulos em <strong>, no estilo do exemplo do usuário.
- Inclua links reais apenas se estiverem sustentados pela documentação local ou pela pesquisa web complementar.
- Escolha um ícone/emoji coerente para o personagem.
- Para movelist.dat, mantenha o formato clássico do jogo, em inglês, com cabeçalhos MUGEN <#f0f000>:TITLE:</>.
- Responda obrigatoriamente via tool call.`;

    const userPrompt = `Gere o conteúdo para este personagem MUGEN.

METADADOS PRINCIPAIS:
- Nome interno: "${name || "Não informado"}"
- Display name: "${displayname || name || "Não informado"}"
- Autor: "${author || "Não informado"}"
- Pasta: "${folderName || "Não informado"}"
- Versão/Data: "${versiondate || "Não informado"}"

CAMPOS DO DEF:
${defFieldsStr}

COMENTÁRIOS DO DEF:
${(comments || []).join(" | ") || "Nenhum comentário."}

COMANDOS EXTRAÍDOS DO CMD:
${commandsStr}

DOCUMENTAÇÃO AUXILIAR DA PASTA:
${docsStr}

PESQUISA WEB COMPLEMENTAR:
${webResearch.summary}

LINKS WEB ENCONTRADOS:
${webResearch.citationUrls.join("\n") || "Nenhum link confirmado."}

IMPORTANTE:
- Monte o HTML do site no formato editorial brasileiro que o usuário mostrou.
- O campo installFolder e selectDefEntry devem seguir a pasta detectada neste staging.
- Se houver informações suficientes, detalhe paletas, updates e curiosidades.
- Gere o movelist.dat separadamente, em inglês, para o jogo.`;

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
              name: "set_movelist",
              description: "Define o movelist.dat e a ficha HTML do site do personagem",
              parameters: {
                type: "object",
                properties: {
                  movelistDat: { type: "string", description: "Conteúdo completo do movelist.dat em inglês, formato in-game MUGEN." },
                  siteData: {
                    type: "object",
                    properties: {
                      icon: { type: "string" },
                      title: { type: "string" },
                      author: { type: "string" },
                      releaseDate: { type: "string" },
                      version: { type: "string" },
                      platforms: { type: "array", items: { type: "string" } },
                      officialSite: { type: "string" },
                      installFolder: { type: "string" },
                      selectDefEntry: { type: "string" },
                      stageExample: { type: "string" },
                      about: { type: "string" },
                      controls: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: { name: { type: "string" }, input: { type: "string" } },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      specialAttacks: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: { name: { type: "string" }, input: { type: "string" } },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      hyperMovesLevel1: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: { name: { type: "string" }, input: { type: "string" } },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      hyperMovesLevel2: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: { name: { type: "string" }, input: { type: "string" } },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      hyperMovesLevel3: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: { name: { type: "string" }, input: { type: "string" } },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      exMotionsAndCounters: { type: "array", items: { type: "string" } },
                      extras: { type: "array", items: { type: "string" } },
                      palettes: { type: "array", items: { type: "string" } },
                      updates: { type: "array", items: { type: "string" } },
                      trivia: { type: "array", items: { type: "string" } },
                      thanksMessage: { type: "string" },
                      footer: { type: "string" },
                      sourceLinks: { type: "array", items: { type: "string" } },
                      html: { type: "string" },
                    },
                    required: ["icon", "title", "author", "releaseDate", "version", "platforms", "officialSite", "installFolder", "selectDefEntry", "stageExample", "about", "controls", "specialAttacks", "hyperMovesLevel1", "hyperMovesLevel2", "hyperMovesLevel3", "exMotionsAndCounters", "extras", "palettes", "updates", "trivia", "thanksMessage", "footer", "sourceLinks", "html"],
                    additionalProperties: false,
                  },
                  confidence: { type: "number", description: "Confiança geral de 0 a 100" },
                },
                required: ["movelistDat", "siteData", "confidence"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_movelist" } },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("generate-movelist AI error:", response.status, errorText);
      const fallback = buildFallbackResult({ displayname, name, author, versiondate, folderName, commands: normalizedCommands, webLinks: webResearch.citationUrls });
      return new Response(JSON.stringify(fallback), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      const fallback = buildFallbackResult({ displayname, name, author, versiondate, folderName, commands: normalizedCommands, webLinks: webResearch.citationUrls });
      return new Response(JSON.stringify(fallback), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const result = JSON.parse(toolCall.function.arguments);
    if (Array.isArray(webResearch.citationUrls) && result?.siteData && Array.isArray(result.siteData.sourceLinks) && result.siteData.sourceLinks.length === 0) {
      result.siteData.sourceLinks = webResearch.citationUrls;
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-movelist error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
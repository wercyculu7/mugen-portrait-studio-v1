// v5.0 - 2026-03-24 - FORCE REDEPLOY - Nome determinístico local, knownAs obrigatório
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { extractCharacterIdentityLocally, sanitizeText } from "../_shared/mugenExtraction.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function collectOutputText(data: any) {
  const texts: string[] = [];
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const content of item.content || []) {
      if (content?.type === "output_text" && content.text) texts.push(content.text);
    }
  }
  return texts.join("\n").trim();
}

async function runWebResearch(apiKey: string, context: { displayName: string; author?: string }) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1",
      tools: [{ type: "web_search" }],
      input: `Pesquise na web SOMENTE para complementar um personagem MUGEN já identificado localmente.

Nome confirmado localmente: ${context.displayName}
Autor relacionado: ${sanitizeText(context.author || "não informado")}

REGRAS:
- NÃO tente renomear o personagem.
- Procure apenas um possible knownAs/apelido/título e se ele é original ou pertence a alguma franquia.
- Se não houver evidência clara, escreva vazio.

Responda EXATAMENTE neste formato:
knownAs: <valor ou vazio>
franchise: <valor ou original>
evidence: <1 frase curta em português>`,
    }),
  });

  if (!response.ok) {
    console.error("web search error:", response.status, await response.text());
    return { knownAs: "", franchise: "", evidence: "Pesquisa web indisponível." };
  }

  const text = collectOutputText(await response.json());
  return {
    knownAs: text.match(/knownAs:\s*(.*)/i)?.[1]?.trim() || "",
    franchise: text.match(/franchise:\s*(.*)/i)?.[1]?.trim() || "",
    evidence: text.match(/evidence:\s*(.*)/i)?.[1]?.trim() || "Pesquisa web sem evidência útil.",
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles } = await req.json();

    console.log("[rename-character v5.0] INPUT:", JSON.stringify({ name, displayname, author, folderName }));

    const local = extractCharacterIdentityLocally({
      name,
      displayname,
      author,
      folderName,
      comments,
      moveNames,
      documentationFiles,
    });

    console.log("[rename-character v5.0] LOCAL:", JSON.stringify({
      displayName: local.displayName, knownAs: local.knownAs, slug: local.slug,
      needsWebKnownAs: local.needsWebKnownAs, fallback: local.generatedKnownAsFallback,
    }));

    let webKnownAs = "";
    let webFranchise = "";
    let webEvidence = "Pesquisa web não foi necessária.";

    if (local.needsWebKnownAs) {
      const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
      if (OPENAI_API_KEY) {
        const web = await runWebResearch(OPENAI_API_KEY, {
          displayName: local.displayName,
          author,
        });
        webKnownAs = sanitizeText(web.knownAs);
        webFranchise = sanitizeText(web.franchise);
        webEvidence = web.evidence;
      }
    }

    const knownAs = local.knownAs || webKnownAs || local.generatedKnownAsFallback;
    console.log("[rename-character v5.0] FINAL:", JSON.stringify({ displayName: local.displayName, knownAs, franchise }));
    const franchise = local.franchise !== "original" ? local.franchise : sanitizeText(webFranchise || local.franchise || "original");
    const reasoning = [
      `Nome principal definido localmente como '${local.displayName}'.`,
      ...local.reasoningLines.map((line) => `- ${line}`),
      local.knownAs ? `KnownAs encontrado nos arquivos: '${local.knownAs}'.` : "KnownAs não apareceu claramente nos arquivos.",
      webKnownAs ? `Complemento da web: '${webKnownAs}'.` : "A web não trouxe apelido confiável; fallback aplicado somente no knownAs.",
      `Franquia final: '${franchise}'.`,
      `Observação: displayName NUNCA foi trocado por alias/título.`,
      `Evidência web: ${webEvidence}`,
    ].join("\n");

    return new Response(JSON.stringify({
      displayName: local.displayName,
      knownAs,
      slug: local.slug,
      folderName: local.folderName,
      franchise,
      confidence: local.confidence,
      reasoning,
    }), {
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

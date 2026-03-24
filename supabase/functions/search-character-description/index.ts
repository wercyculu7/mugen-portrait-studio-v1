import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// v2 — force redeploy
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      characterName,
      franchise,
      author,
      localDescription,
    } = await req.json();

    if (!characterName && !localDescription) {
      return json({ error: "characterName or localDescription is required" }, 400);
    }

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      return json({ error: "OPENAI_API_KEY not configured" }, 500);
    }

    const hasLocalDescription = typeof localDescription === "string" && localDescription.trim().length > 0;
    const searchContext = [
      characterName ? `Character: ${characterName}` : "",
      franchise ? `Franchise/Game hint: ${franchise}` : "",
      author ? `Author/Creator hint: ${author}` : "",
      hasLocalDescription ? `Verified local description to translate/adapt to English:\n${localDescription.trim().slice(0, 10000)}` : "",
    ].filter(Boolean).join("\n\n");

    const systemPrompt = hasLocalDescription
      ? `You are a MUGEN character archivist.

You received VERIFIED local character text extracted from the user's files.
Your job is to convert it into clean English without inventing facts.

RULES:
- Translate/adapt ONLY what is present in the local text.
- Keep character names, move names, franchise names, and proper nouns intact.
- Do NOT add facts from the internet when localDescription is provided.
- If the text is only technical noise and contains no real story/profile, return {"found":false}.
- Output concise but complete English prose in 2-6 paragraphs.
- Also extract the best author name if present in the text; otherwise keep the provided author hint if meaningful.
- Respond with JSON only: {"found":true,"description":"...","source":"local files","author":"..."} or {"found":false}`
      : `You are a MUGEN character researcher.

Given a character name plus optional hints, return a VERIFIED English description.

RULES:
- Prefer known franchise/canon lore when the character belongs to a real franchise.
- For original MUGEN creations, use only information that is plausibly known from the MUGEN community.
- Never fabricate a backstory.
- If you cannot find reliable information, return {"found":false}.
- Also extract the most likely author/creator name when available.
- Respond with JSON only: {"found":true,"description":"...","source":"...","author":"..."} or {"found":false}`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1",
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: searchContext },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) return json({ error: "Rate limited, try again later" }, 429);
      if (response.status === 402) return json({ error: "Credits exhausted" }, 402);
      const t = await response.text();
      console.error("search-character-description AI error:", response.status, t);
      return json({ error: `AI error ${response.status}` }, 500);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return json({ found: false, error: "Could not parse AI response", raw: content.slice(0, 500) });
    }

    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return json(parsed);
    } catch (parseErr) {
      console.error("Failed to parse AI JSON:", parseErr, content);
      return json({ found: false, error: "Invalid AI JSON", raw: content.slice(0, 500) });
    }
  } catch (e) {
    console.error("search-character-description error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
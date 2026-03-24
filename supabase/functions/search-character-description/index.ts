import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { characterName, franchise, author } = await req.json();

    if (!characterName) {
      return new Response(JSON.stringify({ error: "characterName is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const searchContext = [
      `Character: ${characterName}`,
      franchise ? `Franchise/Game: ${franchise}` : '',
      author ? `Author/Creator: ${author}` : '',
    ].filter(Boolean).join('\n');

    const systemPrompt = `You are a MUGEN fighting game character researcher. Given a character name, search your knowledge for the character's backstory, lore, or description.

RULES:
- If the character is from a known franchise (Street Fighter, King of Fighters, Guilty Gear, etc.), provide the character's official lore/backstory.
- If the character is an original MUGEN creation, try to find any known information about them.
- If you truly cannot find ANY information about this character, respond with EXACTLY: {"found": false}
- NEVER invent or fabricate a story. Only provide real, verified information.
- Keep the description concise but complete (2-6 paragraphs).
- Write in Portuguese (Brazilian).
- Respond as JSON: {"found": true, "description": "...", "source": "franchise name or 'MUGEN community'"} or {"found": false}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: searchContext },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "character_description",
              description: "Return the character description or indicate not found",
              parameters: {
                type: "object",
                properties: {
                  found: { type: "boolean", description: "Whether a description was found" },
                  description: { type: "string", description: "The character backstory/lore in Portuguese" },
                  source: { type: "string", description: "Where the info comes from (franchise name or MUGEN community)" },
                },
                required: ["found"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "character_description" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited, try again later" }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Credits exhausted" }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    console.log("[search-character-description] raw response:", JSON.stringify(data).slice(0, 500));

    // Extract from tool call
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (toolCall?.function?.arguments) {
      try {
        const args = JSON.parse(toolCall.function.arguments);
        return new Response(JSON.stringify(args), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (parseErr) {
        console.error("Failed to parse tool call args:", parseErr);
      }
    }

    // Fallback: try to parse content directly
    const content = data.choices?.[0]?.message?.content || "";
    try {
      const parsed = JSON.parse(content);
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch {
      return new Response(JSON.stringify({ found: false, error: "Could not parse AI response" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (e) {
    console.error("search-character-description error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

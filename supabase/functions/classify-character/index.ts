import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const systemPrompt = `You are a MUGEN fighting game character analyst. Your job is to classify a character's elemental/combat type based on their move names, character name, and metadata.

Available types (pick 1 primary, optionally 1 secondary):
- fire: Fire attacks, explosions, flames (e.g. Hadouken, Fire Ball, Inferno)
- ice: Ice/freeze attacks (e.g. Ice Beam, Frozen, Blizzard, Sub-Zero)
- thunder: Electric/lightning (e.g. Thunder, Spark, Lightning, Raiden)
- wind: Wind/aerial (e.g. Tornado, Hurricane, Gale, Fujin)
- aqua: Water attacks (e.g. Tsunami, Tidal, Water, Aqua)
- dark: Dark/shadow/demon (e.g. Shadow, Dark, Demon, Hell, Nightmare)
- light: Light/holy/divine (e.g. Holy, Divine, Sacred, Angel, Flash)
- necro: Death/poison/curse (e.g. Poison, Death, Skull, Curse, Plague)
- blade: Weapon/sword user (e.g. Slash, Cut, Blade, Sword, Katana)
- gunner: Firearms/projectiles (e.g. Shoot, Gun, Bullet, Missile, Bomb)
- brawler: Pure melee fighter, martial arts (e.g. Punch, Kick, Uppercut - default for most fighters)
- psycho: Psychic/telekinesis/magic (e.g. Psycho, Mind, Teleport, Magic, Soul)
- speed: Speed/rush fighter (e.g. Rush, Dash, Flash, Rapid, Blitz)
- guard: Defensive/tank (e.g. Shield, Counter, Block, Reflect, Armor)
- chaos: Unpredictable/random/multi-element (e.g. Random, Wild, Morph, Copy)

Rules:
1. Every character MUST have a primary type.
2. Secondary type is optional - only add if clearly supported by moves.
3. "brawler" is the default if the character is a generic melee fighter with no clear element.
4. Look at move names first (strongest signal), then character name, then comments.
5. Known characters: use your knowledge (e.g. Ryu = fire+brawler, Sub-Zero = ice, Scorpion = fire, Ragna = dark+blade).

You MUST respond using the provided tool.`;

    const userPrompt = `Classify this MUGEN character:

- Name: "${displayname || name}"
- Author: "${author || 'unknown'}"
- Folder: "${folderName}"
- Comments: ${comments?.slice(0, 10)?.join(" | ") || "none"}
- Move names (from .cmd): ${moveNames?.slice(0, 30)?.join(", ") || "none"}

Determine the primary type and optional secondary type.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_character_type",
              description: "Set the character's combat/elemental type classification",
              parameters: {
                type: "object",
                properties: {
                  primaryType: {
                    type: "string",
                    enum: ["fire", "ice", "thunder", "wind", "aqua", "dark", "light", "necro", "blade", "gunner", "brawler", "psycho", "speed", "guard", "chaos"],
                    description: "The primary combat type of the character",
                  },
                  secondaryType: {
                    type: "string",
                    enum: ["fire", "ice", "thunder", "wind", "aqua", "dark", "light", "necro", "blade", "gunner", "brawler", "psycho", "speed", "guard", "chaos", "none"],
                    description: "Optional secondary type, or 'none' if not applicable",
                  },
                  confidence: {
                    type: "number",
                    description: "Confidence level 0-100 in the classification",
                  },
                  reasoning: {
                    type: "string",
                    description: "Brief explanation of why these types were chosen, citing specific move names or character knowledge",
                  },
                },
                required: ["primaryType", "secondaryType", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_type" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded, try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error("AI gateway error");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("No tool call response from AI");
    }

    const result = JSON.parse(toolCall.function.arguments);
    if (result.secondaryType === "none") result.secondaryType = null;

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

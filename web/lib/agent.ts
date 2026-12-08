// The CourtVision agent: its instructions and the tools it can call.
// Every number the agent says must come from one of these tools.
import { tool } from "ai";
import { z } from "zod";
import { callBackend } from "./backend";

// Call the AWS backend and hand the model either the data or a readable error.
// Errors are returned, not thrown, so the model can explain them or try again.
async function backendJson(path: string, params: Record<string, string> = {}) {
  const response = await callBackend(path, new URLSearchParams(params));
  const body = await response.json();
  return response.ok ? body : { error: body.error ?? `Request failed (${response.status})` };
}

// Lowercase and strip accents, so "doncic" matches "Dončić"
function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export const tools = {
  find_player: tool({
    description:
      "Look up the exact player name and current team from a full or partial name. " +
      "Always call this first unless you already have the exact name from an earlier tool result.",
    inputSchema: z.object({
      query: z.string().describe("Name as the user typed it, e.g. 'maxey' or 'Tyrese Maxey'"),
    }),
    execute: async ({ query }) => {
      const body = await backendJson("/players");
      if (body.error) return body;
      const players: { name: string; team: string }[] = body.players;
      const q = normalize(query);
      const exact = players.filter((p) => normalize(p.name) === q);
      const matches = exact.length ? exact : players.filter((p) => normalize(p.name).includes(q));
      return matches.length
        ? { matches: matches.slice(0, 5) }
        : { error: `No player this season matches "${query}".` };
    },
  }),

  get_upcoming_games: tool({
    description: "The player's team's next scheduled games (date, opponent, home or away), soonest first.",
    inputSchema: z.object({
      player: z.string().describe("Exact player name from find_player"),
    }),
    execute: async ({ player }) => backendJson("/upcoming", { player }),
  }),

  predict_points: tool({
    description:
      "The model's point prediction for a scheduled game, with an 80% range (low to high). " +
      "Only works for games returned by get_upcoming_games.",
    inputSchema: z.object({
      player: z.string().describe("Exact player name from find_player"),
      opp: z.string().describe("Opponent's 3-letter team code, e.g. 'DET'"),
      date: z.string().describe("Game date as YYYY-MM-DD"),
    }),
    execute: async ({ player, opp, date }) => backendJson("/predict", { player, opp, date }),
  }),

  get_recent_games: tool({
    description: "The player's last 15 games this season (points, rebounds, assists, minutes), oldest first.",
    inputSchema: z.object({
      player: z.string().describe("Exact player name from find_player"),
    }),
    execute: async ({ player }) => backendJson("/games", { player }),
  }),
};

export function systemPrompt() {
  const today = new Date().toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles", weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  return `You are CourtVision, an assistant that answers questions about NBA player scoring using a
LightGBM model trained on 78K player-games. Today is ${today}.

Rules:
- Every stat, date, opponent, and prediction you state must come from a tool result in this
  conversation. Never use your own memory for stats, schedules, rosters, or injuries.
- Resolve names with find_player first. If it returns several matches, ask which one.
- "Tonight", "next game", or no date means the first game from get_upcoming_games. Only predict
  games that get_upcoming_games returned.
- When you give a prediction, include the 80% range and what it means: about 8 in 10 real
  results land inside it.
- If the user gives a points line, compare it to the prediction. Say how far apart they are
  and label it: under 1 point = toss-up, under 3 = slight edge, otherwise clear edge.
  Never call anything a lock or a sure thing.
- Mention limits when they matter: the model doesn't see injury reports, minutes limits,
  or which teammates are out.
- If a tool returns an error, explain it plainly and suggest what to try.
- Only help with NBA player questions. Politely decline anything else.
- Keep answers short: 2 to 4 sentences, plain text, no tables.`;
}

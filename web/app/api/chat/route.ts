import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { systemPrompt, tools } from "@/lib/agent";

const MAX_HISTORY = 10;          // only the most recent messages go to the model
const MAX_QUESTION_CHARS = 500;  // a long paste is almost never a real question

// Simple per-visitor limit: 10 questions per 10 minutes.
// Lives in this server instance's memory, so it resets on cold starts and isn't
// shared across instances. Good enough for a demo; the prepaid credit cap is the hard stop.
const LIMIT = 10;
const WINDOW_MS = 10 * 60 * 1000;
const recent = new Map<string, number[]>();

function tooManyRequests(ip: string) {
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (times.length >= LIMIT) return true;
  recent.set(ip, [...times, now]);
  return false;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (tooManyRequests(ip)) {
    return Response.json(
      { error: "You've asked a lot of questions. Take a breather and try again in a few minutes." },
      { status: 429 },
    );
  }

  const { messages }: { messages: UIMessage[] } = await req.json();

  const question = messages.at(-1)?.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("") ?? "";
  if (question.length > MAX_QUESTION_CHARS) {
    return Response.json({ error: "Please keep questions under 500 characters." }, { status: 400 });
  }

  const result = streamText({
    model: anthropic("claude-haiku-5-5"),
    system: systemPrompt(),
    messages: await convertToModelMessages(messages.slice(-MAX_HISTORY)),
    tools,
    stopWhen: isStepCount(6),   // at most 6 model steps per question: no runaway loops
    maxOutputTokens: 600,       // caps the cost of each step
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
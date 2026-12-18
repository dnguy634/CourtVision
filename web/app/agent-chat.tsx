"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";

// What to show while each tool runs, keyed by tool name
const TOOL_LABELS: Record<string, string> = {
  find_player: "Finding the player",
  get_upcoming_games: "Checking the schedule",
  predict_points: "Running the model",
  get_recent_games: "Pulling recent games",
  get_model_accuracy: "Checking the track record",
  get_prediction_history: "Pulling past predictions",
};

const SUGGESTIONS = [
  "Is Curry going over 24.5 next game?",
  "How accurate have you been on Giannis?",
  "How has LeBron James played lately?",
  "Is Luka Dončić playing tonight?"
];

export default function AgentChat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat();
  const listRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  // Keep the newest message in view as text streams in
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    sendMessage({ text: question });
    setInput("");
  }

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-panel p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-extrabold">Ask CourtVision</h2>
        <span className="rounded-full bg-lime px-3 py-1 text-xs font-bold text-ink">Agent</span>
      </div>

      {messages.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              className="rounded-full border-2 border-edge px-3.5 py-2 text-sm text-muted hover:border-flame hover:text-white"
            >
              {s}
            </button>
          ))}
        </div>
      ) : (
        <div ref={listRef} className="flex max-h-96 flex-col gap-3 overflow-y-auto pr-1" aria-live="polite">
          {messages.map((message) =>
            message.role === "user" ? (
              <p key={message.id} className="self-end rounded-2xl bg-flame px-4 py-2.5 font-medium text-ink">
                {message.parts.map((part) => (part.type === "text" ? part.text : "")).join("")}
              </p>
            ) : (
              <div key={message.id} className="flex flex-col gap-2 self-start">
                {message.parts.map((part, i) => {
                  if (part.type === "text") {
                    return (
                      <p key={i} className="whitespace-pre-wrap rounded-2xl bg-ink px-4 py-2.5 leading-relaxed">
                        {part.text}
                      </p>
                    );
                  }
                  if (part.type.startsWith("tool-") && "state" in part) {
                    const name = part.type.slice("tool-".length);
                    const done = part.state === "output-available";
                    const failed = part.state === "output-error";
                    return (
                      <span key={i} className="w-fit rounded-full border-2 border-edge px-3 py-1 text-xs text-muted">
                        {failed ? "✕" : done ? "✓" : "…"} {TOOL_LABELS[name] ?? name}
                      </span>
                    );
                  }
                  return null;
                })}
              </div>
            ),
          )}
          {status === "submitted" && <p className="animate-pulse text-sm text-muted">Thinking…</p>}
        </div>
      )}

      {error && <p className="text-sm text-[#FFB4A8]">Something went wrong. Try asking again.</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex items-center gap-2 rounded-full border-2 border-edge bg-ink py-1.5 pl-5 pr-1.5 focus-within:border-flame"
      >
        <input
          name="ask"
          aria-label="Ask CourtVision"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          placeholder="“Maxey vs DET, over 22.5?”"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-full bg-lime px-4 py-2 text-sm font-bold text-ink disabled:opacity-50"
        >
          {busy ? "…" : "Ask"}
        </button>
      </form>
    </section>
  );
}
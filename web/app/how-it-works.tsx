"use client";

import { useState } from "react";

const STEPS = [
  "Pick a player, their opponent, the game date, and home or away.",
  "Add a points line (optional) to see which way the model leans.",
  "Read the range: about 80% of real scores land inside it.",
];

export default function HowItWorks() {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="how-it-works-panel"
        onClick={() => setOpen((isOpen) => !isOpen)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className={open ? "text-white" : "hover:text-white"}
      >
        How it works
      </button>

      {open && (
        // pt-3 (not mt-3) so the mouse never crosses a gap that would close the popup
        <div id="how-it-works-panel" className="absolute right-0 top-full z-20 w-80 pt-3">
          <div className="rounded-3xl border-2 border-edge bg-panel p-5 text-left shadow-2xl">
            <p className="font-display text-lg font-extrabold text-white">Predict your favorite players</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              CourtVision pulls every NBA box score each morning and predicts how many points a
              player will score in their next game, from recent form, rest, missed games, home or
              away, and how many points the opponent usually gives up.
            </p>
            <ol className="mt-4 flex flex-col gap-2.5">
              {STEPS.map((step, i) => (
                <li key={step} className="flex gap-3 text-sm text-white">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-flame text-xs font-extrabold text-ink">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
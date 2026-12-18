"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Removes a player, then re-renders the server page so the list updates
export default function RemoveButton({ player }: { player: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    await fetch(`/api/watchlist?${new URLSearchParams({ player })}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <button onClick={remove} disabled={busy} className="text-xs text-muted hover:text-white disabled:opacity-60">
      {busy ? "Removing…" : "Remove"}
    </button>
  );
}

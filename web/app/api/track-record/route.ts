import { NextRequest } from "next/server";
import { getTrackRecord } from "@/lib/accuracy";

// GET /api/track-record?player=...: the player's last 10 graded predictions
export async function GET(request: NextRequest) {
  const player = request.nextUrl.searchParams.get("player")?.trim();
  if (!player || player.length > 80) {
    return Response.json({ error: "Missing or invalid 'player'" }, { status: 400 });
  }
  try {
    return Response.json({ player, predictions: await getTrackRecord(player) });
  } catch (err) {
    console.error("track-record query failed", err);
    return Response.json({ error: "Could not load the track record" }, { status: 500 });
  }
}
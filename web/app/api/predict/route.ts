import { NextRequest, NextResponse } from "next/server";

// Retry once on 503: the first request after a quiet period can hit a Lambda cold start
async function fetchWithRetry(url: string): Promise<Response> {
  const response = await fetch(url, { cache: "no-store" });
  if (response.status !== 503) return response;
  return fetch(url, { cache: "no-store" });
}

export async function GET(request: NextRequest) {
  const apiUrl = process.env.PREDICT_API_URL;
  if (!apiUrl) {
    return NextResponse.json({ error: "PREDICT_API_URL is not configured" }, { status: 500 });
  }

  // Pass the same query parameters (player, opp, date, home) through to AWS
  const upstream = await fetchWithRetry(`${apiUrl}?${request.nextUrl.searchParams.toString()}`);
  const body = await upstream.json();
  return NextResponse.json(body, { status: upstream.status });
}
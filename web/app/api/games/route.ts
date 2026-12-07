import { NextRequest } from "next/server";
import { callBackend } from "@/lib/backend";

export async function GET(request: NextRequest) {
  return callBackend("/games", request.nextUrl.searchParams);
}
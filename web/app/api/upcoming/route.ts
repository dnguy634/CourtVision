import { NextRequest } from "next/server";
import { callBackend } from "@/lib/backend";

export async function GET(request: NextRequest) {
  return callBackend("/upcoming", request.nextUrl.searchParams);
}
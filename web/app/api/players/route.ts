import { NextRequest } from "next/server";
import { callBackend } from "@/lib/backend";

export async function GET(request: NextRequest) {
  return callBackend("/players", request.nextUrl.searchParams);
}
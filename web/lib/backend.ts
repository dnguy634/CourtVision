// Shared by every server route: call the AWS backend, retrying once on a cold-start 503
export async function callBackend(path: string, searchParams: URLSearchParams): Promise<Response> {
  const base = process.env.BACKEND_URL;
  if (!base) {
    return Response.json({ error: "BACKEND_URL is not configured" }, { status: 500 });
  }

  const url = `${base}${path}?${searchParams.toString()}`;
  let upstream = await fetch(url, { cache: "no-store" });
  if (upstream.status === 503) {
    upstream = await fetch(url, { cache: "no-store" });
  }
  return Response.json(await upstream.json(), { status: upstream.status });
}
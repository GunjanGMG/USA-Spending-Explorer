import { NextResponse } from "next/server";

export const runtime = "edge";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const text = searchParams.get("text");

  if (!text) {
    return NextResponse.json({ error: "Missing text query param." }, { status: 400 });
  }

  const upstream = new URL(
    "https://sam.gov/api/prod/entity-information/v1/api/entity-picker-data"
  );
  upstream.searchParams.set("random", Date.now().toString());
  upstream.searchParams.set("size", "10");
  upstream.searchParams.set("fieldName", "legalBusinessNameSuggest");
  upstream.searchParams.set("exclusionStatusFlag", "null");
  upstream.searchParams.set("index", "awd");
  upstream.searchParams.set("text", text);

  const response = await fetch(upstream.toString(), {
    method: "GET",
    headers: {
      "accept": "*/*",
      "accept-language": "en-US,en;q=0.9",
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "origin": "https://sam.gov",
      "referer": "https://sam.gov/"
    },
    cache: "no-store"
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

import { NextRequest, NextResponse } from "next/server";

// Also receives push receipts from public/sw.js; keep the route for those.
//
// TEMPORARY diagnostics for the iPhone "Add files does nothing" bug: the
// browser posts short events (page started, button tapped, errors) and we
// print them to the Vercel runtime log. Remove the page events once the bug is fixed.
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const clean = Object.fromEntries(
      Object.entries(body)
        .slice(0, 8)
        .map(([k, v]) => [k.slice(0, 20), String(v).slice(0, 300)]),
    );
    console.log("[client-log]", JSON.stringify(clean));
  } catch {
    // ignore malformed reports
  }
  return new NextResponse(null, { status: 204 });
}

import { NextResponse } from "next/server";
import { fetchDisplayBoard } from "@/lib/adapters/cgat-displayboard";
import { benchFromSlug } from "@/lib/benches";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/cgat/[bench]/display-board">,
) {
  const bench = benchFromSlug((await ctx.params).bench);
  if (!bench) {
    return NextResponse.json({ error: "Unknown bench" }, { status: 404 });
  }
  try {
    const entries = await fetchDisplayBoard(bench);
    return NextResponse.json({
      bench,
      entries,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 502 },
    );
  }
}

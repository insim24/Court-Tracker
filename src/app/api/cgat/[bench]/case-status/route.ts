import { NextRequest, NextResponse } from "next/server";
import {
  searchCaseByCaseNo,
  CASE_TYPES,
  type CaseTypeId,
} from "@/lib/adapters/cgat-cases";
import { benchFromSlug } from "@/lib/benches";

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/cgat/[bench]/case-status">,
) {
  const bench = benchFromSlug((await ctx.params).bench);
  if (!bench) {
    return NextResponse.json({ error: "Unknown bench" }, { status: 404 });
  }
  const { searchParams } = new URL(request.url);
  const caseTypeId = Number(searchParams.get("caseTypeId")) as CaseTypeId;
  const caseNo = searchParams.get("caseNo");
  const caseYear = searchParams.get("caseYear");

  if (!(caseTypeId in CASE_TYPES) || !caseNo || !caseYear) {
    return NextResponse.json(
      { error: "caseTypeId, caseNo, and caseYear are required" },
      { status: 400 },
    );
  }

  try {
    const results = await searchCaseByCaseNo({
      bench,
      caseTypeId,
      caseNo,
      caseYear,
    });
    return NextResponse.json(results);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 502 },
    );
  }
}

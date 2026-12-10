import { NextRequest, NextResponse } from "next/server";
import { searchByPartyName, type PartyType } from "@/lib/adapters/cgat-cases";
import { benchFromSlug } from "@/lib/benches";

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/cgat/[bench]/party-search">,
) {
  const bench = benchFromSlug((await ctx.params).bench);
  if (!bench) {
    return NextResponse.json({ error: "Unknown bench" }, { status: 404 });
  }
  const { searchParams } = new URL(request.url);
  const partyType = Number(searchParams.get("partyType")) as PartyType;
  const partyName = searchParams.get("partyName");

  if (![1, 2, 3].includes(partyType) || !partyName) {
    return NextResponse.json(
      {
        error:
          "partyType (1=Applicant, 2=Respondent, 3=Both) and partyName are required",
      },
      { status: 400 },
    );
  }

  try {
    const results = await searchByPartyName({ bench, partyType, partyName });
    return NextResponse.json(results);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 502 },
    );
  }
}

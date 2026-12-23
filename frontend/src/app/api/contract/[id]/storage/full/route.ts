import { NextResponse } from "next/server";
import { getFullStorageEntries } from "@/lib/soroban";
import { INDEXER_UNAVAILABLE, isIndexerConfigured } from "@/lib/indexed-db";
import { rateLimitRequest } from "@/lib/rate-limit";
import { isContractId } from "@/lib/strkey-validation";

export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: Request, { params }: Params) {
  const limited = await rateLimitRequest(req, { scope: "contract-storage-full" });
  if (limited) return limited;
  if (!isContractId(params.id))
    return NextResponse.json({ error: "Invalid contract ID" }, { status: 400 });

  if (!isIndexerConfigured()) {
    return NextResponse.json(
      {
        error:
          "No indexer configured for this deployment — full storage enumeration isn't available.",
      },
      { status: 501 }
    );
  }

  try {
    const entries = await getFullStorageEntries(params.id);
    return NextResponse.json({ entries });
  } catch (err) {
    console.error("Indexer database unavailable:", err);
    return NextResponse.json({ error: INDEXER_UNAVAILABLE }, { status: 503 });
  }
}

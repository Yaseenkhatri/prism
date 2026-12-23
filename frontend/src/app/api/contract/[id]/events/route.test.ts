/**
 * With an indexer configured, a failing Postgres query must surface as a 503
 * with a clear body, not an unhandled 500.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

vi.mock("@/lib/soroban", () => ({
  getContractEventsPage: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimitRequest: vi.fn(() => null),
}));

import { GET } from "./route";
import { getContractEventsPage } from "@/lib/soroban";

const CONTRACT_ID = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const params = { params: { id: CONTRACT_ID } };
const url = `http://localhost/api/contract/${CONTRACT_ID}/events`;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/contract/[id]/events database outage", () => {
  it("returns 503 when the indexer database query fails", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://indexer");
    vi.mocked(getContractEventsPage).mockRejectedValue(
      new Error("ECONNREFUSED")
    );

    const res = await GET(new Request(url), params);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      events: [],
      nextCursor: null,
      error: "Indexer database unavailable",
    });
  });

  it("rethrows when no indexer is configured", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.mocked(getContractEventsPage).mockRejectedValue(new Error("boom"));

    await expect(GET(new Request(url), params)).rejects.toThrow("boom");
  });
});

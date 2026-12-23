/**
 * With an indexer configured, a failing Postgres query must surface as a 503
 * with a clear body, not an unhandled 500.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

vi.mock("@/lib/soroban", () => ({
  getInvocationHistoryPage: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimitRequest: vi.fn(() => null),
}));

import { GET } from "./route";
import { getInvocationHistoryPage } from "@/lib/soroban";

const CONTRACT_ID = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const params = { params: { id: CONTRACT_ID } };
const url = `http://localhost/api/contract/${CONTRACT_ID}/invocations`;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/contract/[id]/invocations database outage", () => {
  it("returns 503 when the indexer database query fails", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://indexer");
    vi.mocked(getInvocationHistoryPage).mockRejectedValue(
      new Error("ECONNREFUSED")
    );

    const res = await GET(new Request(url), params);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      invocations: [],
      nextCursor: null,
      error: "Indexer database unavailable",
    });
  });

  it("rethrows when no indexer is configured", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.mocked(getInvocationHistoryPage).mockRejectedValue(new Error("boom"));

    await expect(GET(new Request(url), params)).rejects.toThrow("boom");
  });
});

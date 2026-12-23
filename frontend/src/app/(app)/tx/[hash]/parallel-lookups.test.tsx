/**
 * The tx page's independent lookups must overlap rather than run one after
 * another. Every mock starts a delay and records when it began and ended; if
 * the lookups ran in sequence, some would begin after another had finished.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const HASH = "a".repeat(64);
const log: string[] = [];
const delayed = <T,>(name: string, value: T) =>
  vi.fn(async () => {
    log.push(`start:${name}`);
    await new Promise((r) => setTimeout(r, 20));
    log.push(`end:${name}`);
    return value;
  });

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  return {
    ...actual,
    xdr: {
      ...actual.xdr,
      TransactionEnvelope: { fromXDR: () => ({}) },
    },
  };
});
vi.mock("@/lib/horizon", () => ({
  getTransaction: vi.fn(async () => ({
    hash: HASH,
    successful: false,
    operationCount: 1,
    envelopeXdr: "",
    resultXdr: "",
    fee: "100",
  })),
  getTransactionOperations: vi.fn(),
  isNotFound: () => false,
  normalizeTransactionHash: (h: string) => h,
}));
vi.mock("@/lib/soroban", () => ({
  getInvocationReturnValue: vi.fn(),
  getTransactionHostError: vi.fn(),
  getTransactionEvents: vi.fn(),
  getContractWasmInfo: vi.fn(),
}));
vi.mock("@/lib/xdr", () => ({
  decodeInvocations: () => [{ contractId: "C1", functionName: "f", args: [] }],
  decodeDeployments: vi.fn(),
  decodeAuthorizations: () => [],
  decodePreconditions: () => null,
  decodeSignatures: () => null,
  getResourceUsage: () => null,
  decodeTransactionFailure: () => ({ status: "undecodable" }),
  describeCredentials: () => "",
}));
vi.mock("@/lib/contract-error", () => ({ describeContractError: () => null }));

import TxPage from "./page";
import { getTransactionOperations } from "@/lib/horizon";
import {
  getContractWasmInfo,
  getInvocationReturnValue,
  getTransactionEvents,
  getTransactionHostError,
} from "@/lib/soroban";
import { decodeDeployments } from "@/lib/xdr";

beforeEach(() => {
  log.length = 0;
  vi.mocked(getInvocationReturnValue).mockImplementation(
    delayed("return", null)
  );
  vi.mocked(getTransactionHostError).mockImplementation(
    delayed("hostError", null)
  );
  vi.mocked(getTransactionEvents).mockImplementation(
    delayed("events", [{ contractId: "C1" }]) as never
  );
  vi.mocked(getTransactionOperations).mockImplementation(delayed("ops", []));
  vi.mocked(decodeDeployments).mockImplementation(delayed("deployments", []));
  vi.mocked(getContractWasmInfo).mockImplementation(delayed("spec", null));
});

describe("tx page lookups", () => {
  it("starts the independent lookups together", async () => {
    // Rendering the mocked data may throw; only the lookup timing matters here.
    await TxPage({ params: Promise.resolve({ hash: HASH }) }).catch(() => {});

    const firstEnd = log.findIndex((l) => l.startsWith("end:"));
    const started = log.slice(0, firstEnd);
    for (const name of ["return", "hostError", "events", "ops"]) {
      expect(started).toContain(`start:${name}`);
    }
  });

  it("fetches specs only after the events they depend on", async () => {
    await TxPage({ params: Promise.resolve({ hash: HASH }) }).catch(() => {});

    expect(log.indexOf("start:spec")).toBeGreaterThan(
      log.indexOf("end:events")
    );
  });
});

import { describe, expect, it } from "vitest";
import { deploymentsToDelete, isNothingUnaliased, isTokenRefused, removalBatches, tokenAlert, type Deployment } from "./vercel-usage";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 9, 12);
const dep = (id: string, daysAgo: number, state = "READY", target: string | null = "production"): Deployment => ({
  id,
  state,
  target,
  createdAt: now - daysAgo * DAY,
});

describe("deploymentsToDelete", () => {
  it("keeps the 10 newest READY production deployments and deletes older ones", () => {
    const list = Array.from({ length: 13 }, (_, i) => dep(`p${i}`, i + 2));
    expect(deploymentsToDelete(list, now)).toEqual(["p10", "p11", "p12"]);
  });

  it("deletes canceled, failed and preview deployments, but not from the last day", () => {
    const list = [dep("live", 3), dep("canceled", 2, "CANCELED", null), dep("preview", 5, "READY", null), dep("building", 0.1, "BUILDING", null)];
    expect(deploymentsToDelete(list, now)).toEqual(["canceled", "preview"]);
  });

  it("a canceled production deployment does not take a kept place", () => {
    const list = [dep("c", 2, "CANCELED"), ...Array.from({ length: 10 }, (_, i) => dep(`p${i}`, i + 3))];
    expect(deploymentsToDelete(list, now)).toEqual(["c"]);
  });

  it("nothing to delete in a short list", () => {
    expect(deploymentsToDelete([dep("a", 1), dep("b", 2)], now)).toEqual([]);
  });
});

describe("removalBatches", () => {
  // 19.12: two canceled previews alone made `remove --safe` find nothing and fail the job.
  it("canceled and failed deployments go without --safe, served ones with it", () => {
    const list: Deployment[] = [
      { id: "c", state: "CANCELED", target: null, createdAt: 1 },
      { id: "e", state: "ERROR", target: "production", createdAt: 2 },
      { id: "r", state: "READY", target: null, createdAt: 3 },
    ];
    expect(removalBatches(list, ["c", "e", "r"])).toEqual({ neverServed: ["c", "e"], safe: ["r"] });
  });
});

describe("isNothingUnaliased", () => {
  it("knows the message of --safe that found nothing", () => {
    expect(isNothingUnaliased('> Could not find unaliased deployments or projects matching "dpl_a". Run `vercel projects ls` to list.')).toBe(true);
    expect(isNothingUnaliased("Error: fetch failed")).toBe(false);
  });
});

describe("isTokenRefused", () => {
  it("knows a refused token", () => {
    expect(isTokenRefused('{"status":"error","reason":"login_required","message":"The token passed with --token is not valid."}')).toBe(true);
    expect(isTokenRefused('{"error":{"code":"forbidden","message":"Not authorized"}}')).toBe(true);
    expect(isTokenRefused("Error: Response status 403")).toBe(true);
  });

  it("a network or server error is not a token problem", () => {
    expect(isTokenRefused('{"error":{"code":"internal_server_error","message":"500"}}')).toBe(false);
    expect(isTokenRefused("getaddrinfo ENOTFOUND api.vercel.com")).toBe(false);
  });
});

describe("tokenAlert", () => {
  it("goes out once a day", () => {
    expect(tokenAlert(new Date(now)).key).toBe("vercel-token:2026-12-09");
  });
});

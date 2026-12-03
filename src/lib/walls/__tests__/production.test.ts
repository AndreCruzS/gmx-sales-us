import { describe, expect, it } from "vitest";
import { PROVIDERS, SERVICES, SERVICE_STATUSES, serviceOf, servicesLine } from "../production";
import type { WallService } from "../types";

const svc = (over: Partial<WallService>): WallService => ({
  service: "milling",
  status: "pending",
  provider: null,
  provider_name: null,
  updated_by: null,
  updated_at: "2026-12-03T10:00:00Z",
  ...over,
});

describe("the production services", () => {
  it("are the two the orders system grades, with its four statuses and two providers", () => {
    expect(SERVICES.map((s) => s.key)).toEqual(["milling", "painting"]);
    expect(SERVICES.map((s) => s.label)).toEqual(["Milling", "Painting"]);
    expect(SERVICE_STATUSES.map((s) => s.key)).toEqual(["not_required", "pending", "in_progress", "completed"]);
    expect(SERVICE_STATUSES.map((s) => s.label)).toEqual(["Not required", "Pending", "In progress", "Completed"]);
    expect(PROVIDERS.map((p) => p.key)).toEqual(["internal", "third_party"]);
  });

  it("finds what was said about one, and nothing when nothing was", () => {
    const list = [svc({ service: "painting", status: "completed" })];
    expect(serviceOf(list, "painting")?.status).toBe("completed");
    expect(serviceOf(list, "milling")).toBeNull();
  });

  it("sums them up in a line for who only reads", () => {
    expect(servicesLine([])).toBe("Milling: not said yet · Painting: not said yet");
    expect(
      servicesLine([
        svc({ service: "milling", status: "in_progress", provider: "internal" }),
        svc({ service: "painting", status: "pending", provider: "third_party", provider_name: "Coral Coatings" }),
      ]),
    ).toBe("Milling: In progress, in-house · Painting: Pending, third party (Coral Coatings)");
    expect(servicesLine([svc({ service: "milling", status: "not_required" })])).toBe(
      "Milling: Not required · Painting: not said yet",
    );
  });
});

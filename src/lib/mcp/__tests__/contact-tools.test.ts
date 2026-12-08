import { describe, expect, it, vi } from "vitest";
import { getAccount, updateContact } from "@/lib/mcp/tools/accounts";
import type { AgentContext } from "@/lib/mcp/context";

const ID = "11111111-1111-4111-8111-111111111111";

/** A chainable stub: every builder method returns itself, awaiting yields `result`. */
function chain(result: unknown, spies: Record<string, unknown[]> = {}) {
  const c: Record<string, unknown> = {};
  const handler = (name: string) => (...a: unknown[]) => {
    (spies[name] ??= []).push(a);
    return c;
  };
  for (const m of ["select", "eq", "is", "order", "limit", "update"]) c[m] = handler(m);
  c.maybeSingle = async () => result;
  c.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res);
  return c;
}

describe("update_contact", () => {
  function ctxFor(prior: Record<string, unknown>) {
    const calls: Record<string, unknown[]> = {};
    const log: unknown[] = [];
    const db = {
      from: (t: string) => {
        if (t === "contacts") {
          const c = chain({ data: prior, error: null }, calls);
          // the write: update(...).eq().eq().select("id") resolves with a row
          (c as { select: unknown }).select = (...a: unknown[]) => {
            (calls.select ??= []).push(a);
            // the first select is the read of the prior row; the second is the write's
            return calls.select.length === 1
              ? chain({ data: prior, error: null }, calls)
              : chain({ data: [{ id: ID }], error: null }, calls);
          };
          (c as { maybeSingle: unknown }).maybeSingle = async () => ({ data: prior, error: null });
          return c;
        }
        return { insert: async (r: unknown) => (log.push(r), { error: null }) };
      },
    };
    return { ctx: { db, me: { orgId: ID }, via: "agent", sessionId: "s" } as unknown as AgentContext, calls, log };
  }

  it("without is_decision_maker keeps influence_level out of the patch and the read", async () => {
    const { ctx, calls } = ctxFor({ account_id: ID, name: "Old" });
    await updateContact(ctx, { id: ID, updated_at: "t", name: "New" });
    const patch = (calls.update[0] as unknown[])[0] as Record<string, unknown>;
    expect(patch).toEqual({ name: "New" });
    expect(String((calls.select[0] as unknown[])[0])).not.toContain("influence_level");
  });

  it("an undo record holds influence_level only when this call patches it", async () => {
    const a = ctxFor({ account_id: ID, name: "Old", influence_level: "DECISION_MAKER" });
    await updateContact(a.ctx, { id: ID, updated_at: "t", name: "New", is_decision_maker: true });
    expect(JSON.stringify(a.log)).not.toContain("influence_level");

    const b = ctxFor({ account_id: ID, influence_level: "HIGH" });
    await updateContact(b.ctx, { id: ID, updated_at: "t", is_decision_maker: true });
    expect(JSON.stringify(b.log)).toContain("influence_level");
  });
});

describe("get_account without an opening", () => {
  function ctxFor(rpc: { data: unknown; error: { code: string } | null }) {
    const acc = { id: ID, name: "Acme", account_type: "DEALER", city: null, state: null, updated_at: "t" };
    const db = {
      from: (t: string) => (t === "accounts" ? chain({ data: acc, error: null }) : chain({ data: [], error: null })),
      rpc: vi.fn(async () => rpc),
    };
    return { db, me: {}, via: "agent", sessionId: "s" } as unknown as AgentContext;
  }
  const text = (r: { content: { type: string; text?: string }[] }) => r.content.map((c) => c.text ?? "").join("\n");

  it("prints no opening section on null", async () => {
    const r = await getAccount(ctxFor({ data: null, error: null }), { id: ID });
    expect(text(r as never)).not.toMatch(/Opening:|Opened on/);
    expect(text(r as never)).toContain("Acme");
  });
  it("prints no opening section on 42501, and does not fail", async () => {
    const r = await getAccount(ctxFor({ data: null, error: { code: "42501" } }), { id: ID });
    expect(text(r as never)).not.toMatch(/Opening:|Opened on/);
    expect(text(r as never)).toContain("Acme");
  });
});

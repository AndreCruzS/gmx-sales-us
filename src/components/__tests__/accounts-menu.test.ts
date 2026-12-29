import { describe, expect, it } from "vitest";
import { ACCOUNTS_MENU, accountsMenuCurrent, underAccounts } from "@/components/accounts-menu";
import { moneyTabHrefs } from "@/components/tab-bar";

describe("Contacts lives inside Accounts", () => {
  it("offers the three readings of the board, the dealers first", () => {
    expect(ACCOUNTS_MENU.map((m) => [m.href, m.label])).toEqual([
      ["/accounts", "Dealers"],
      ["/accounts?type=DISTRIBUTOR", "Distributors"],
      ["/contacts", "Contacts"],
    ]);
  });

  it("counts the people list as part of the Accounts board", () => {
    expect(underAccounts("/accounts")).toBe(true);
    expect(underAccounts("/accounts/8f2c")).toBe(true);
    expect(underAccounts("/contacts")).toBe(true);
    expect(underAccounts("/quotes")).toBe(false);
    expect(underAccounts("/")).toBe(false);
  });

  it("marks one reading as the current one", () => {
    expect(accountsMenuCurrent("/accounts")).toBe("/accounts");
    expect(accountsMenuCurrent("/contacts")).toBe("/contacts");
  });

  it("leaves no Contacts tab on anybody's bar", () => {
    for (const role of ["rep", "support", "manager", "admin", undefined]) {
      expect(moneyTabHrefs(role)).not.toContain("/contacts");
      expect(moneyTabHrefs(role)).toContain("/accounts");
    }
  });

  it("keeps the rest of each bar as it was", () => {
    expect(moneyTabHrefs("rep")).toEqual(["/quotes", "/accounts"]);
    expect(moneyTabHrefs(undefined)).toEqual(["/quotes", "/accounts"]);
    expect(moneyTabHrefs("support")).toEqual(["/dealers", "/accounts"]);
    expect(moneyTabHrefs("manager")).toEqual(["/accounts"]);
    expect(moneyTabHrefs("admin")).toEqual(["/accounts"]);
  });
});

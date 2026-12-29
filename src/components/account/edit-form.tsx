"use client";

// The identity edit (Andre, 2026-09-02): the fields a person corrects — name,
// kind of door, city. Ownership and history stay what they are.

import { useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { ACCOUNT_TYPES, humanize, type AccountType } from "@/lib/domain/enums";
import { getOfflineLayer } from "@/lib/offline";
import type { Account } from "./types";

const TYPES = ACCOUNT_TYPES.map((t) => ({ id: t as string, label: humanize(t) }));

export function AccountEditForm({
  account,
  onSaved,
  onCancel,
}: {
  account: Account;
  onSaved: (next: Account) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.account_type as AccountType);
  const [city, setCity] = useState(account.city ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!account.updated_at || busy) return;
    if (!name.trim()) {
      setError("The account needs a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const changed = { name: name.trim(), account_type: type, city: city.trim() || null };
    try {
      const layer = getOfflineLayer();
      // D61: lands only if the row hasn't moved since it was read.
      await layer.sync.enqueue({
        clientId: account.id,
        entityType: "account",
        op: "update",
        payload: { id: account.id, ...changed },
        baseVersion: account.updated_at,
        blobRef: null,
      });
      void layer.sync.drain();
      onSaved({ ...account, ...changed });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form
      className="card card-pad flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="field" placeholder="Account name" aria-label="Account name" />
      <ChipSelect
        label="What kind of account it is"
        allLabel={humanize(account.account_type)}
        value={type === account.account_type ? "" : type}
        options={TYPES.filter((t) => t.id !== account.account_type)}
        onChange={(id) => setType((id || account.account_type) as AccountType)}
      />
      <input value={city} onChange={(e) => setCity(e.target.value)} className="field" placeholder="City (optional)" aria-label="City" />
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary">
          Save
        </button>
        <button type="button" className="btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

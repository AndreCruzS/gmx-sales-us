"use client";

// A new deal or quote on its own page: the way in from the account, from
// Quotes and from Say it. The form itself is components/deal-form.tsx, which a
// rep's Home opens in the side panel.

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DealForm } from "@/components/deal-form";

export default function NewDealPage() {
  // useSearchParams needs a boundary. `?stage=QUOTE` is how Quotes → "add new"
  // lands here already set to a priced deal, so the rep is not asked to pick
  // the stage they just chose on the previous screen.
  return (
    <Suspense fallback={<div className="stack pt-2" aria-busy="true" />}>
      <NewDeal />
    </Suspense>
  );
}

function NewDeal() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const params = useSearchParams();
  return (
    <DealForm
      accountId={id}
      stage={params.get("stage")}
      said={params.get("say")?.slice(0, 2000) || undefined}
      onSaved={() => router.push(`/accounts/${id}`)}
    />
  );
}

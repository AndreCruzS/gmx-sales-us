"use client";

// SAY IT at an address of its own: a link from outside, a page opened again.
// Inside the app every way in opens the panel over the page one is on
// (components/say/say-panel.tsx).
//
// /say?visit=<id> (Home's "How did it go?") ties it to that planned visit;
// /say?account=<id> to an account.

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SayBox } from "@/components/say/say-box";

export default function SayPage() {
  return (
    <Suspense fallback={null}>
      <SayInner />
    </Suspense>
  );
}

function SayInner() {
  const params = useSearchParams();
  return (
    <div className="saypage">
      <SayBox visitId={params.get("visit")} accountId={params.get("account")} />
    </div>
  );
}

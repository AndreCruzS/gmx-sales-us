"use client";

// The approval page, by a personal link (design 2026-12-11). No session: the
// link is checked by the server on every request.

import { useParams } from "next/navigation";
import { ApprovalPage } from "@/components/walls/approval-page";

export default function GuestApprovalPage() {
  const { token } = useParams<{ token: string }>();
  return <ApprovalPage key={token} token={token} />;
}

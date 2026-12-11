"use client";

import { useParams } from "next/navigation";
import { ApprovalPage } from "@/components/walls/approval-page";

export default function TeamApprovalPage() {
  const { id } = useParams<{ id: string }>();
  return <ApprovalPage key={id} wallId={id} />;
}

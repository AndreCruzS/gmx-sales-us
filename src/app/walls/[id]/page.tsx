"use client";

import { useParams } from "next/navigation";
import { WallProject } from "@/components/walls/wall-project";

export default function WallPage() {
  const { id } = useParams<{ id: string }>();
  return <WallProject key={id} id={id} />;
}

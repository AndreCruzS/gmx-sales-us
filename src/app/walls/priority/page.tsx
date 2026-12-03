"use client";

// The walls Gabriela and Alex marked to skip the line ("Priority Line-Skip" in
// the prototype). The same list, narrowed.

import { WallList } from "@/components/walls/wall-list";

export default function PriorityWallsPage() {
  return <WallList priorityOnly />;
}

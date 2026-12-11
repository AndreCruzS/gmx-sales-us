import type { Metadata } from "next";

// A personal link is nobody's to index.
export const metadata: Metadata = {
  title: "Renderings for approval · Maximo Channel",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ApprovalLayout({ children }: { children: React.ReactNode }) {
  return children;
}

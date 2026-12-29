// HELP — the guide to a rep's Home and to the work after a PK, on a page of its
// own (components/help-guide.tsx). A rep opens the same guide over their Home;
// the desk reaches it from Reps. Any signed-in member may read it. The way back
// is the nav bar's: it returns to wherever the person came from.

import { HelpGuide } from "@/components/help-guide";

export default function HelpPage() {
  return (
    <article className="stack pt-2 help-page">
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">How this works</h1>
      <HelpGuide />
    </article>
  );
}

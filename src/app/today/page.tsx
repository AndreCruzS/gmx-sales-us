// TODAY — a rep's day: the route, the visits, the routine, the action items,
// the open quotes. It was the rep's Home until 2026-12-08, when the
// account-opening cards took that place (Andre); it moved here whole, and it
// still works with no signal.
import Link from "next/link";
import HomeClient from "../home/home-client";

export default function TodayPage() {
  return (
    <>
      <Link href="/" className="t-action back-home">
        ← Home
      </Link>
      <HomeClient />
    </>
  );
}

import { NextResponse } from "next/server";
import { catalogSpecies } from "@/lib/catalog/search";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// The species names Display Walls SUGGESTS for a project's tags: the product
// catalog's own, read by the server (its key never reaches a browser).

export async function GET() {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ species: [] }, { status: 401 });
  return NextResponse.json({ species: await catalogSpecies() }, { headers: { "Cache-Control": "private, max-age=600" } });
}

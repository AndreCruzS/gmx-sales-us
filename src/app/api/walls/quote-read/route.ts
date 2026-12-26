// READING THE PRINTER'S QUOTE (Display Walls, step 6; Andre, 26 Dec 2026).
//
// The PDF is already in its private bucket. It is downloaded here with the
// CALLER'S own session, so storage decides who may read it: somebody who sees
// no price gets no reading. The model copies what is printed; nothing is
// written: what is believed of it is lib/walls/quote.ts, and a person saves it.

import { NextRequest, NextResponse } from "next/server";
import { generateObject } from "ai";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { QUOTE_PROMPT, quoteReadingSchema } from "@/lib/walls/quote-schema";

export const maxDuration = 60;

const QUOTE_MODEL = process.env.QUOTE_VISION_MODEL ?? "anthropic/claude-sonnet-4.6";

const bodySchema = z.object({ path: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const { data: pdf } = await supabase.storage.from("wall-quotes").download(parsed.data.path);
  if (!pdf) return NextResponse.json({ error: "That PDF is not there" }, { status: 404 });

  try {
    const { object } = await generateObject({
      model: QUOTE_MODEL,
      schema: quoteReadingSchema,
      abortSignal: AbortSignal.timeout(50_000),
      messages: [
        {
          role: "user",
          content: [
            { type: "file", data: new Uint8Array(await pdf.arrayBuffer()), mediaType: "application/pdf" },
            { type: "text", text: QUOTE_PROMPT },
          ],
        },
      ],
      providerOptions: { gateway: { user: user.id, tags: ["feature:wall-quote"] } },
    });
    return NextResponse.json({ reading: object });
  } catch (err) {
    console.error("[walls/quote-read]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The quote could not be read" }, { status: 502 });
  }
}

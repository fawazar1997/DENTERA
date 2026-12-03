import { NextResponse } from "next/server";
import { applyCoordinatorsSeed } from "@/lib/coordinatorSeed";

export const dynamic = "force-dynamic";

/** Puts the distribution from the server's settings in force (once; counts only). */
export async function POST() {
  try {
    return NextResponse.json(await applyCoordinatorsSeed());
  } catch {
    return NextResponse.json({ error: "seed" }, { status: 500 });
  }
}

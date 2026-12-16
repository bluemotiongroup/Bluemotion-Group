import { redirect } from "next/navigation";

/** A sede virou a página inicial do sistema. */
export default async function SedePage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const sp = await searchParams;
  redirect(sp.sala ? `/?sala=${encodeURIComponent(sp.sala)}` : "/");
}

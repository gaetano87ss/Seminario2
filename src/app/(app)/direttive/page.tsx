import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { CommunicationsView } from "@/components/views/communications-view";

export const metadata = { title: "Direttive del Rettore" };

export default async function DirettivePage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <CommunicationsView
      category="rettore"
      title="Direttive generali del Rettore"
      subtitle="Comunicazioni ufficiali, disposizioni comunitarie e direttive per tutta la comunità."
    />
  );
}

import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { CommunicationsView } from "@/components/views/communications-view";

export const metadata = { title: "Comunicazioni dei Padri Spirituali" };

export default async function PadriSpiritualiPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <CommunicationsView
      category="padri_spirituali"
      title="Comunicazioni dei Padri Spirituali"
      subtitle="Avvisi spirituali, ritiri, incontri e messaggi formativi per la comunità."
    />
  );
}

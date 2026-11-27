import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { CommunicationsView } from "@/components/views/communications-view";

export const metadata = { title: "Comunicazioni dei Formatori" };

export default async function FormatoriPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <CommunicationsView
      category="formatore"
      title="Comunicazioni del Formatore"
      subtitle="Indicazioni formative, avvisi di percorso e comunicazioni educative."
    />
  );
}

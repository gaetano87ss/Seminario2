import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { CommunicationHub } from "@/components/views/communication-hub";

export const metadata = { title: "Gruppi, avvisi e sondaggi" };

export default async function ComunicazionePage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return <CommunicationHub />;
}

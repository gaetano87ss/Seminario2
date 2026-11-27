import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { LiturgyView } from "@/components/views/liturgy-view";

export const metadata = { title: "Liturgia e orari" };

export default async function LiturgiaPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return <LiturgyView />;
}

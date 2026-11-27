import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { EquipeView } from "@/components/views/equipe-view";
import { isEquipeMember } from "@/lib/permissions";

export const metadata = { title: "Équipe Formativa" };

export default async function EquipePage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  // Doppia protezione: interfaccia + RLS (equipe_formativa_select)
  if (!isEquipeMember(profile?.role)) redirect("/dashboard");

  return <EquipeView />;
}

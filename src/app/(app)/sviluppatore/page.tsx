import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { DeveloperView } from "@/components/views/developer-view";

export const metadata = { title: "Area Sviluppatore" };

export default async function SviluppatorePage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "seminarista_sviluppatore") redirect("/dashboard");

  return <DeveloperView />;
}

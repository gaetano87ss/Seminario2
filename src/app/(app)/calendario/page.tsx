import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { CalendarView } from "@/components/views/calendar-view";

export const metadata = { title: "Calendario" };

export default async function CalendarioPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return <CalendarView />;
}

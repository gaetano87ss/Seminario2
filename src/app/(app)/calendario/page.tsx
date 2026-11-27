import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { CalendarScheduleView } from "@/components/views/calendar-schedule-view";

export const metadata = { title: "Calendario" };

export default async function CalendarioPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return <CalendarScheduleView />;
}

import { isSupabaseConfigured } from "@/lib/supabase/server";
import { SetupNotice } from "@/components/setup-notice";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RecoverForm } from "@/components/auth/recover-form";

export const metadata = { title: "Recupero password" };

export default function RecoverPage() {
  return (
    <AuthLayout title="Recupera password" subtitle="Ti invieremo un link sicuro per impostare una nuova password.">
      {isSupabaseConfigured() ? <RecoverForm /> : <SetupNotice />}
    </AuthLayout>
  );
}

import { isSupabaseConfigured } from "@/lib/supabase/server";
import { SetupNotice } from "@/components/setup-notice";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata = { title: "Registrazione" };

export default function RegisterPage() {
  return (
    <AuthLayout
      wide
      title="Registrazione"
      subtitle="Crea il tuo account nella comunità del Seminario: il ruolo e le commissioni determinano le sezioni visibili."
    >
      {isSupabaseConfigured() ? <RegisterForm /> : <SetupNotice />}
    </AuthLayout>
  );
}

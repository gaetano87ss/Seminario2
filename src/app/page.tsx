import Link from "next/link";
import { AuthLayout } from "@/components/auth/auth-layout";
import { APP_AUTHOR, APP_CREDIT, APP_INSTITUTION, APP_NAME } from "@/lib/constants";

export default function RootPage() {
  return (
    <AuthLayout
      title="Benvenuto"
      subtitle={`${APP_NAME} è l'applicazione ufficiale della comunità del ${APP_INSTITUTION}: liturgia, calendario, commissioni, incarichi e comunicazioni, sempre sincronizzati nel cloud.`}
    >
      <div className="space-y-4">
        <Link href="/login" className="btn btn-primary w-full">
          Accedi
        </Link>
        <Link href="/registrazione" className="btn btn-ghost w-full">
          Registrati
        </Link>
        <p className="text-center text-[0.7rem] leading-relaxed muted">{APP_CREDIT} · © {new Date().getFullYear()} {APP_AUTHOR}</p>
      </div>
    </AuthLayout>
  );
}

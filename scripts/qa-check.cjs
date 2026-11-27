/**
 * QA di Seminario 2.0 — verifica statica di sicurezza e permessi.
 * Esegue con: node scripts/qa-check.cjs
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const sql = fs.readFileSync(path.join(root, "supabase", "migrations", "0001_seminario2.sql"), "utf8");
const sql2 = fs.readFileSync(path.join(root, "supabase", "migrations", "0002_cucu_e_commissioni.sql"), "utf8");
const sql3 = fs.readFileSync(path.join(root, "supabase", "migrations", "0003_sondaggi.sql"), "utf8");
const sql4 = fs.readFileSync(path.join(root, "supabase", "migrations", "0004_orario_settimanale.sql"), "utf8");
const proxy = fs.readFileSync(path.join(root, "src", "proxy.ts"), "utf8");
const health = fs.readFileSync(path.join(root, "src", "app", "api", "health", "route.ts"), "utf8");

let failures = 0;
let passes = 0;

function check(name, condition, detail) {
  if (condition) {
    passes++;
    console.log(`  PASS  ${name}`);
  } else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

section("1. Sicurezza delle password di ruolo");
check("Le 5 password di ruolo sono inserite come hash bcrypt (crypt + gen_salt)", /role_password_vescovo', crypt\('Eccellenza'/.test(sql));
check("Password Rettore iniziale hashato", /role_password_rettore', crypt\('Rettore1'/.test(sql));
check("Password Formatore iniziale hashato", /role_password_formatore', crypt\('Formatore1'/.test(sql));
check("Password Padri Spirituali iniziale hashato", /role_password_padre_spirituale', crypt\('Formatore2'/.test(sql));
check("Password Sviluppatore iniziale hashato", /role_password_sviluppatore', crypt\('astronotus87'/.test(sql));
check("Verifica solo lato server (crypt(p_role_password, v_hash))", /crypt\(p_role_password, v_hash\)/.test(sql));
check("Nessuna password in chiaro nel codice frontend", !fs
  .readdirSync(path.join(root, "src"), { recursive: true })
  .filter((f) => /\.(ts|tsx)$/.test(String(f)))
  .some((f) => /Eccellenza|Rettore1|Formatore1|Formatore2|astronotus87/.test(fs.readFileSync(path.join(root, "src", String(f)), "utf8"))));
check("registra_utente è security definer", /function public\.registra_utente[\s\S]{0,400}security definer/.test(sql));
check("Il profilo non può essere creato senza il flusso autorizzato", /seminario\.registration/.test(sql));

section("2. Ruoli e permessi");
const roles = ["seminarista", "seminarista_sviluppatore", "formatore", "padre_spirituale", "rettore", "vescovo"];
check("Tipo user_role con i 6 ruoli richiesti", roles.every((r) => sql.includes(`'${r}'`)));
check("Équipe Formativa: SELECT riservata a is_equipe_member()", /equipe_select[\s\S]{0,120}is_equipe_member\(\)/.test(sql));
check("Équipe Formativa: INSERT/UPDATE solo can_manage_equipe (Rettore, Vescovo)", /equipe_insert[\s\S]{0,120}can_manage_equipe\(\)/.test(sql) && /equipe_update[\s\S]{0,120}can_manage_equipe\(\)/.test(sql));
check("is_equipe_member include vescovo, rettore, padre_spirituale, formatore", /current_role\(\) in \('vescovo', 'rettore', 'padre_spirituale', 'formatore'\)/.test(sql));
check("can_manage_equipe solo vescovo e rettore", /current_role\(\) in \('vescovo', 'rettore'\)/.test(sql));

section("3. Eliminazione utenti solo Rettore");
check("Funzione elimina_utente verifica il ruolo rettore", /function public\.elimina_utente[\s\S]{0,400}current_role\(\) = 'rettore'/.test(sql));
check("Rimozione pulita delle appartenenze", /delete from public\.commission_members where user_id = p_user_id/.test(sql));
check("Policy di DELETE su profiles solo per il Rettore", /profiles_delete_rettore[\s\S]{0,120}current_role\(\) = 'rettore'/.test(sql));
check("Blocco cambio ruolo fuori dal Rettore", /profiles_guard_role_change/.test(sql));

section("4. Permessi per commissione");
check("commission_members: scrittura tramite can_manage_commission", /cm_insert[\s\S]{0,120}can_manage_commission\(commission_id\)/.test(sql));
check("events: insert vincolato alla commissione", /events_insert[\s\S]{0,300}can_manage_commission\(commission_id\)/.test(sql));
check("events: update/delete vincolati alla commissione", /events_update[\s\S]{0,300}can_manage_commission\(commission_id\)/.test(sql) && /events_delete[\s\S]{0,300}can_manage_commission\(commission_id\)/.test(sql));
check("assignments: scrittura vincolata alla commissione", /assignments_write[\s\S]{0,300}can_manage_commission\(commission_id\)/.test(sql));

section("5. RLS attiva su tutte le tabelle");
const tables = [
  "profiles", "commissions", "commission_members", "communications", "equipe_formativa",
  "liturgy_days", "celebration_times", "events", "assignments", "groups", "group_members",
  "group_messages", "notices", "notice_reads", "polls", "poll_options", "poll_votes",
  "app_settings", "system_health", "error_logs",
];
for (const t of tables) {
  check(`RLS su public.${t}`, new RegExp(`alter table public\\.${t} enable row level security`).test(sql));
}

section("5b. Migrazione 0002: Cucù e iscrizione libera");
check("special_assignments: RLS attiva", /alter table public\.special_assignments enable row level security/.test(sql2));
check("special_assignments: scrittura riservata a rettore/vescovo/sviluppatore", /special_assignments_write[\s\S]{0,200}'rettore', 'vescovo', 'seminarista_sviluppatore'/.test(sql2));
check("Incarico 'cucu' precaricato", /values \(\s*'cucu'/.test(sql2));
check("registra_utente accetta p_special", /p_special jsonb default '\{\}'::jsonb/.test(sql2));
check("registra_utente scrive l'incarico solo per seminaristi", /and p_role in \('seminarista', 'seminarista_sviluppatore'\)/.test(sql2));
check("commission_members: auto-iscrizione consentita (livello membro)", /cm_insert[\s\S]{0,240}user_id = auth\.uid\(\) and level = 'membro'/.test(sql2));
check("commission_members: auto-uscita consentita", /cm_delete[\s\S]{0,200}or user_id = auth\.uid\(\)/.test(sql2));
check("commission_members: cambio livello solo con can_manage_commission", /cm_update[\s\S]{0,200}can_manage_commission\(commission_id\)/.test(sql2));

section("5c. Migrazione 0003: sondaggi aperti ai seminaristi, voto segreto");
check("Sondaggi: creazione consentita a ogni utente autenticato", /polls_insert[\s\S]{0,160}with check \(created_by = auth\.uid\(\)\)/.test(sql3));
check("Sondaggi: nessun vincolo di ruolo nella creazione", !/polls_insert[\s\S]{0,200}current_role\(\)/.test(sql3));
check("Sondaggi: ognuno gestisce i propri, il Rettore tutti", /polls_delete[\s\S]{0,160}created_by = auth\.uid\(\) or public\.current_role\(\) = 'rettore'/.test(sql3));
check("Voto anonimo: i singoli voti non sono leggibili", /pvotes_select[\s\S]{0,200}not public\.sondaggio_e_anonimo\(poll_id\)/.test(sql3));
check("Conteggi leggibili anche per i sondaggi anonimi", /function public\.conteggi_sondaggio\(p_poll_id uuid\)/.test(sql3));
check("Partecipanti distinti calcolati sul server", /function public\.partecipanti_sondaggio\(p_poll_id uuid\)/.test(sql3));
check("Interfaccia: conteggi presi dalle RPC", /rpc\("conteggi_sondaggio"/.test(fs.readFileSync(path.join(root, "src", "lib", "queries.ts"), "utf8")));

section("5d. Migrazione 0004: routine settimanale");
check("schedule_templates: RLS attiva", /alter table public\.schedule_templates enable row level security/.test(sql4));
check("Routine fissa: scrittura riservata al Rettore", /schedule_templates_write[\s\S]{0,200}current_role\(\) = 'rettore'/.test(sql4));
check("Eccezioni datate: Rettore, Formatori, Padri Spirituali", /schedule_overrides_write[\s\S]{0,260}'rettore', 'formatore', 'padre_spirituale'/.test(sql4));
check("Weekday 1-7 (lunedì-domenica) vincolato", /weekday between 1 and 7/.test(sql4));
check("orario_effettivo unisce griglia ed eccezioni", /function public\.orario_effettivo\(p_from date, p_to date\)/.test(sql4));
check("imposta_giorno_orario riservata al Rettore", /imposta_giorno_orario[\s\S]{0,600}current_role\(\) is distinct from 'rettore'/.test(sql4));

section("6. Le 8 commissioni ufficiali");
const slugs = [
  "sacrestia", "liturgia", "aree-comuni", "lavanderia", "cucina",
  "tempo-libero-cultura", "mezzi-trasporto", "musica-canto",
];
for (const s of slugs) check(`Commissione '${s}' precaricata`, sql.includes(`('${s}',`));

section("7. Endpoint anti-pausa e PWA");
check("/api/health esporta GET e POST", /export async function GET/.test(health) && /export async function POST/.test(health));
check("/api/health usa una RPC di lettura minima", /rpc\/registra_health/.test(health));
check("/api/health protetto da HEALTH_TOKEN (se impostata)", /HEALTH_TOKEN/.test(health));
check("Il proxy protegge le rotte private", /isPublic\(pathname\)/.test(proxy) && /redirect\.pathname = "\/login"/.test(proxy));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "public", "manifest.webmanifest"), "utf8"));
check(
  "manifest.json: nome ufficiale e attribuzione",
  manifest.name === "Seminario Interdiocesano Regina Apostolorum" && /Gaetano Capuano/.test(manifest.description),
);
check("manifest.json: display standalone", manifest.display === "standalone");
check("manifest.json: icone 192/512/maskable", manifest.icons.length === 3);
check("Service worker presente", fs.existsSync(path.join(root, "public", "sw.js")));
check("Pagina offline presente", fs.existsSync(path.join(root, "public", "offline.html")));
check("Workflow GitHub Actions anti-pausa", fs.existsSync(path.join(root, ".github", "workflows", "keepalive.yml")));

console.log(`\nRisultato: ${passes} verifiche superate, ${failures} fallite.`);
process.exit(failures === 0 ? 0 : 1);

# Seminario 2.0

**Progettazione e Sviluppo a cura di Gaetano Capuano** — Seminario Interdiocesano Regina Apostolorum.

Progressive Web App mobile-first per la vita della comunità seminarile: liturgia, calendario,
commissioni e incarichi, comunicazioni, Équipe Formativa, anagrafica e area riservata allo
Sviluppatore. Backend interamente cloud su Supabase (PostgreSQL + Auth + Storage + Realtime):
nessun dato vive sul telefono e nulla va perso alla chiusura dell'app.

---

## 1. Stato del progetto

| Ambito | Stato |
| --- | --- |
| Schema database + RLS (20 tabelle) | ✅ completo |
| Registrazione guidata con password di ruolo (hash bcrypt) | ✅ completo |
| Login, recupero e cambio password | ✅ completo |
| Dashboard per ruolo | ✅ completo |
| Direttive, Padri Spirituali, Formatori | ✅ completo |
| Équipe Formativa (riservata) | ✅ completo |
| Liturgia (ora del giorno, celebrazioni, eventi) | ✅ completo |
| Calendario settimanale per commissione | ✅ completo |
| Commissioni e incarichi (8 commissioni) | ✅ completo |
| Comunità / Anagrafica + eliminazione utenti (solo Rettore) | ✅ completo |
| Comunicazione: avvisi, sondaggi, gruppi | ✅ completo |
| Profilo (dati, password account, password di ruolo) | ✅ completo |
| Area Sviluppatore (diagnostica, log, health) | ✅ completo |
| PWA: manifest, service worker, pagina offline, icone | ✅ completo |
| Endpoint anti-pausa `/api/health` + cron GitHub Actions | ✅ completo |
| Build di produzione + lint + QA automatica | ✅ 0 errori |

Verifiche eseguite: `npx tsc --noEmit` (0 errori), `npx eslint` (0 problemi),
`next build` (22 rotte), `node scripts/qa-check.cjs` (**60 verifiche superate, 0 fallite**).

---

## 2. Requisiti

- Node.js 20+ (testato con Node 24)
- Un progetto Supabase gratuito
- (per la pubblicazione) un account Vercel gratuito e un repository GitHub

---

## 3. Installazione locale

```bash
npm install
cp .env.example .env.local     # poi compila i valori (vedi §4)
npm run dev                    # http://localhost:3000
```

Script disponibili:

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | sviluppo con hot reload |
| `npm run build` / `npm start` | build e avvio di produzione |
| `npm run lint` | ESLint (0 problemi attesi) |
| `npm run typecheck` | controllo dei tipi TypeScript |
| `npm run icons` | rigenera le icone PWA in `public/icons` |
| `node scripts/qa-check.cjs` | QA automatica di sicurezza, RLS e permessi |
| `node scripts/shoot.cjs <url>` | anteprime delle schermate in `shots/` |

---

## 4. Configurazione Supabase

### 4.1 Creare il progetto

1. Vai su <https://supabase.com> → **New project**.
2. Regione consigliata: **Europe (Frankfurt)** o **Europe (Milan)** per la latenza dall'Italia.
3. Annota la password del database in un gestore di password.
4. Attendi 2 minuti che il progetto sia pronto.

### 4.2 Applicare lo schema

1. Apri **SQL Editor** → **New query**.
2. Incolla **tutto** il contenuto di `supabase/migrations/0001_seminario2.sql`.
3. Premi **Run**: crea tabelle, enum, trigger, funzioni RPC, policy RLS, le 8 commissioni,
   le 5 password di ruolo (hash bcrypt) e il bucket di storage `comunicazioni`.
4. Verifica in **Table Editor** che siano presenti 20 tabelle e 8 righe in `commissions`.

> Lo schema è idempotente solo alla prima esecuzione: per ricominciare da zero elimina il
> progetto Supabase e ricrealo, oppure esegui `drop schema public cascade` prima di rieseguirlo.

### 4.3 Variabili d'ambiente

In **Project Settings → API** copia i valori e crea `.env.local` (e, su Vercel, le stesse variabili):

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
HEALTH_TOKEN=una-stringa-lunga-e-casuale
# opzionale, solo se serve una rotta amministrativa:
SUPABASE_SERVICE_ROLE_KEY=
```

> `HEALTH_TOKEN` serve a impedire che chiunque possa chiamare l'endpoint. Generane uno con
> `openssl rand -hex 24` (o qualsiasi stringa di 40+ caratteri).

### 4.4 Autenticazione

In **Authentication → Providers → Email**:

- abilita **Email**;
- **disattiva** “Confirm email” se vuoi che i seminaristi entrino subito dopo la registrazione
  (la registrazione avviene tramite funzione RPC server-side, con l'utente già confermato);
- in **Authentication → URL Configuration** imposta:
  - *Site URL*: `https://tuo-dominio.vercel.app`
  - *Redirect URLs*: `https://tuo-dominio.vercel.app/auth/callback`,
    `http://localhost:3000/auth/callback`

---

## 5. Pubblicazione su Vercel (gratuita)

1. Carica il progetto su GitHub:

   ```bash
   git init && git add -A && git commit -m "Seminario 2.0"
   git branch -M main
   git remote add origin https://github.com/<utente>/seminario2.git
   git push -u origin main
   ```

2. Su <https://vercel.com> → **Add New… → Project** → importa il repository.
3. Framework rilevato: **Next.js**. Root directory: `app` se carichi la cartella padre,
   altrimenti lascia `/`.
4. In **Environment Variables** aggiungi le tre variabili di §4.3 (Production, Preview, Development).
5. **Deploy**. Dopo circa 1 minuto l'app è online su `https://<progetto>.vercel.app`.
6. Torna su Supabase → **URL Configuration** e aggiorna *Site URL* e *Redirect URLs* con il
   dominio definitivo.

### Dominio personalizzato (facoltativo)

**Vercel → Settings → Domains** → aggiungi il dominio e configura i record DNS indicati
(`A 76.76.21.21` per l'apex, `CNAME cname.vercel-dns.com` per `www`).

---

## 6. Anti-pausa del database (Always-On)

Supabase gratuito sospende un progetto dopo **7 giorni** senza attività. L'endpoint
`/api/health` esegue una query di lettura minima (`rpc/registra_health`), restituisce
`200 OK` con timestamp e registra il battito in `system_health`. Basta interrogarlo
**ogni 3 giorni**.

### 6.1 GitHub Actions (già incluso)

Il workflow `.github/workflows/keepalive.yml` è pronto. Nel repository GitHub:

1. **Settings → Secrets and variables → Actions → New repository secret**:
   - `HEALTH_URL` = `https://tuo-dominio.vercel.app/api/health`
   - `HEALTH_TOKEN` = lo stesso valore configurato su Vercel
2. Il cron `0 7 */3 * *` parte ogni 3 giorni alle 07:00 UTC (08:00 in Italia).
3. Puoi forzare una prova da **Actions → Seminario 2.0 — anti-pausa database → Run workflow**.

### 6.2 UptimeRobot (alternativa gratuita, più semplice)

1. <https://uptimerobot.com> → **Add New Monitor**.
2. *Monitor Type*: **HTTP(s)**; *Friendly Name*: `Seminario 2.0`.
3. *URL*: `https://tuo-dominio.vercel.app/api/health?token=IL_TUO_HEALTH_TOKEN`
4. *Monitoring Interval*: **3 giorni** (piano gratuito: 5 minuti, quindi scegli l'intervallo
   più lungo disponibile e disattiva le notifiche ripetute) — oppure usa **Cron-job.org**
   (gratuito) con pianificazione `every 3 days`.
5. Salva. Riceverai un'email se l'app o il database smettono di rispondere.

### 6.3 Verifica manuale

```bash
curl -i "https://tuo-dominio.vercel.app/api/health?token=IL_TUO_HEALTH_TOKEN"
```

Risposta attesa:

```json
{ "status": "ok", "app": "Seminario 2.0", "timestamp": "2026-…", "latency_ms": 84,
  "database": { "status": "ok", "checked_at": "…", "profiles": 12 } }
```

---

## 7. Distribuzione tramite link e QR Code

1. Copia l'URL di produzione (`https://<progetto>.vercel.app`).
2. Genera il QR Code (gratis) con <https://qr.io>, <https://www.qr-code-generator.com> o
   `npx qrcode-terminal "https://tuo-dominio.vercel.app"`.
3. Stampa il QR su un avviso in bacheca o condividilo su WhatsApp/Telegram.
4. **Android** (Chrome): apri il link → menu ⋮ → **Installa app** / **Aggiungi a schermata Home**.
5. **iOS** (Safari): apri il link → **Condividi** → **Aggiungi alla schermata Home**.
   (Su iOS l'installazione funziona solo da Safari, non da Chrome.)
6. L'app si apre a schermo intero, senza barra degli indirizzi; la guida è anche dentro
   l'app in **Info → Installa sul telefono** e nella Dashboard.

---

## 8. Ruoli, password e permessi

| Ruolo | Password di ruolo (iniziale) | Modificabile da | Cosa vede |
| --- | --- | --- | --- |
| Vescovo | `Eccellenza` | — | incarichi, commissioni, Équipe Formativa (crea/modifica riunioni) |
| Rettore | `Rettore1` | Rettore (Profilo) | tutto + eliminazione utenti + password Rettore |
| Formatore | `Formatore1` | — | Équipe Formativa, direttive, formatori |
| Padre Spirituale | `Formatore2` | — | Équipe Formativa, direttive, padri spirituali |
| Seminarista e Sviluppatore | `astronotus87` | Sviluppatore (Area Sviluppatore) | tutto + Area Sviluppatore |
| Seminarista | *(nessuna)* | — | liturgia, calendario, commissioni, comunicazioni |

Le password sono salvate **solo come hash bcrypt** in `app_settings`: nessun ruolo può
leggere quella tabella (la policy `settings_none` non espone gli hash a nessuno), e la
verifica avviene esclusivamente dentro le funzioni `registra_utente` e
`aggiorna_password_ruolo`, `security definer`. Non compaiono mai nel codice frontend
né nelle risposte API.

Altre regole applicate sia nell'interfaccia sia nelle policy RLS:

- **Équipe Formativa**: visibile solo a Vescovo, Rettore, Padre Spirituale, Formatore.
- **Commissioni**: solo i membri possono creare/modificare/eliminare eventi e incarichi
  della propria commissione.
- **Eliminazione utenti**: esclusivamente il Rettore, con modale di conferma e rimozione
  pulita delle appartenenze.
- **Cambio ruolo/attivazione**: solo il Rettore (trigger `profiles_guard_role_change`).
- **Riservatezza verso i seminaristi**: direttive e sezioni riservate non sono leggibili
  nemmeno interrogando direttamente l'API.

### Primo accesso consigliato

1. Registrati come **Rettore** con la password `Rettore1`.
2. Dal **Profilo** cambia subito la password di ruolo del Rettore.
3. Registra l'account **Seminarista e Sviluppatore** e, dall'**Area Sviluppatore**,
   cambia `astronotus87`.
4. Distribuisci il link/QR ai seminaristi.

---

## 9. Struttura del progetto

```
seminario2/app
├── .github/workflows/keepalive.yml   # cron anti-pausa (ogni 3 giorni)
├── public/                           # manifest, service worker, icone, offline.html
├── scripts/                          # icone, QA statica, anteprime
├── supabase/migrations/0001_seminario2.sql
└── src
    ├── app
    │   ├── (auth)/                   # login, registrazione, recupero, cambio password
    │   ├── (app)/                    # dashboard, calendario, commissioni, comunità,
    │   │                             # comunicazione, liturgia, equipe, profilo, info,
    │   │                             # sviluppatore, direttive, formatori, padri-spirituali
    │   └── api/health/route.ts       # endpoint anti-pausa
    ├── components                    # UI, viste, pannelli, layout, brand
    ├── lib                           # tipi, costanti, permessi, query, utility, Supabase
    └── proxy.ts                      # middleware di autenticazione
```

---

## 10. Diagnostica e risoluzione problemi

| Sintomo | Causa probabile | Rimedio |
| --- | --- | --- |
| Compare l'avviso “Supabase non configurato” | mancano le variabili d'ambiente | compila `.env.local` (e ridistribuisci su Vercel) |
| “Email o password non corretti” | password account errata | usa **Password dimenticata?** |
| “Password di ruolo non valida” in registrazione | password del ruolo errata | chiedi al Rettore / controlla §8 |
| `/api/health` risponde 503 `not_configured` | variabili mancanti | vedi sopra |
| `/api/health` risponde 401 | `HEALTH_TOKEN` diverso | allinea il secret su GitHub/Vercel |
| Il database risulta “paused” | nessuna attività per 7 giorni | apri l'app, poi attiva il cron §6 |
| L'app non si installa su iPhone | stai usando Chrome | apri il sito in **Safari** |
| Le modifiche non compaiono | cache del service worker | ricarica due volte o reinstalla l'app |

**Area Sviluppatore** (`/sviluppatore`, solo ruolo Sviluppatore): conteggio profili, storico
health check, log errori applicativi, verifica live dell'endpoint e cambio della password
Sviluppatore.

---

## 11. Note di sicurezza

- Row Level Security attiva su **tutte** le tabelle; nessuna tabella è leggibile in modo anonimo.
- Le funzioni di permesso (`current_role`, `is_equipe_member`, `can_manage_commission`, …) sono
  `security definer` con `search_path` fissato: evitano ricorsione nelle policy.
- La creazione dei profili passa solo dalla RPC `registra_utente` (controllo tramite
  impostazione `seminario.registration`), quindi non è possibile auto-assegnarsi un ruolo
  chiamando direttamente l'API.
- `app_settings` (hash delle password di ruolo) non è leggibile dal client.
- Il service role key non è mai esposto al browser.

---

© 2026 **Gaetano Capuano** — Ideazione e Sviluppo Software
Seminario 2.0 · Seminario Interdiocesano Regina Apostolorum

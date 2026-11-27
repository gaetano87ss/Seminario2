# Notifiche ad app chiusa — istruzioni Vercel

**Seminario 2.0** · Seminario Interdiocesano Regina Apostolorum
Ideazione e sviluppo: Gaetano Capuano

Senza questa configurazione le notifiche arrivano **solo con l'app aperta**.
Con questi passaggi arrivano **anche ad app chiusa**, come una vera app.

Tempo richiesto: **circa 10 minuti**.

---

## PASSO 0 — Prima esegui la migrazione

Se non l'hai ancora fatto: apri `supabase/migrations/0005_documenti_e_notifiche.sql`, copia tutto e incollalo nel **SQL Editor** di Supabase → **Run**.
Senza la tabella `push_subscriptions` le notifiche non hanno dove registrarsi.

---

## PASSO 1 — Genera le chiavi (2 minuti)

Le chiavi servono al telefono per fidarsi dei messaggi che arrivano dal tuo server.

**Modo più semplice:** le ho già generate per te. Sono queste:

```
Public Key
BF-NLNQk4RP_sqs5yCc0lsCC0uRHDCpOMNm66_lKY7ia0qZFt-dM4NjVf6gbADtEVg6rf2XpyKbJN4fMpGh6_Y4

Private Key
W7DN0cHSoVRP5Vw3khETplEurugGxE5JIEGGJxzgH2U
```

> ⚠️ **La Private Key è un segreto.** Va solo in Vercel, non va scritta nel codice, non va pubblicata, non va mandata in chat o per messaggio. Se per qualche motivo viene esposta, genera una coppia nuova (vedi in fondo) e ripeti il Passo 2.

**Modo alternativo** (se preferisci chiavi tue), sul computer con Node installato:

```
npx web-push generate-vapid-keys
```

---

## PASSO 2 — Inserisci le variabili su Vercel (4 minuti)

1. Vai su **vercel.com** e accedi
2. Apri il progetto **seminario2app**
3. Menu in alto: **Settings**
4. Colonna sinistra: **Environment Variables**
5. Per ognuna delle cinque righe qui sotto: scrivi il **Name**, incolla il **Value**, lascia selezionati **Production**, **Preview** e **Development**, poi premi **Save**

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `BF-NLNQk4RP_sqs5yCc0lsCC0uRHDCpOMNm66_lKY7ia0qZFt-dM4NjVf6gbADtEVg6rf2XpyKbJN4fMpGh6_Y4` |
| `VAPID_PUBLIC_KEY` | `BF-NLNQk4RP_sqs5yCc0lsCC0uRHDCpOMNm66_lKY7ia0qZFt-dM4NjVf6gbADtEVg6rf2XpyKbJN4fMpGh6_Y4` |
| `VAPID_PRIVATE_KEY` | `W7DN0cHSoVRP5Vw3khETplEurugGxE5JIEGGJxzgH2U` |
| `VAPID_SUBJECT` | `mailto:gaetano87ss@gmail.com` |
| `NOTIFY_TOKEN` | `seminario-notify-2026` |

> `VAPID_SUBJECT` è un semplice contatto: metti la tua email.
> `NOTIFY_TOKEN` è la "password" che protegge l'invio delle notifiche: puoi cambiarla con una tua stringa lunga a piacere. **Annotala**, ti serve al Passo 5.

---

## PASSO 3 — Manca una variabile importante

L'invio a tutti i telefoni ha bisogno di leggere gli abbonamenti, e la tabella è protetta.
Serve la **chiave di servizio** di Supabase (una variabile che forse non hai ancora messo):

1. **supabase.com** → progetto `hdzonhdtegrlsdkwawjs` → **Project Settings** → **API**
2. Nella sezione **Project API keys** copia la chiave **`service_role`** (quella marcata *secret*)
3. Torna su Vercel → **Settings** → **Environment Variables** → **Add New**:
   - Name: `SUPABASE_SERVICE_ROLE_KEY`
   - Value: la chiave `service_role` appena copiata
   - Ambienti: tutti e tre → **Save**

> ⚠️ Questa chiave ha pieni poteri sul database: va **solo** in Vercel, mai nel codice e mai in un messaggio.

---

## PASSO 4 — Ripubblica il sito (2 minuti)

Le variabili hanno effetto solo dopo un nuovo deploy.

1. Su Vercel apri la scheda **Deployments**
2. Sul deployment più in alto premi i tre puntini **⋯**
3. Scegli **Redeploy**
4. Conferma con **Redeploy** (non serve toccare nulla)

Attendi la fine (spunta verde, circa 2 minuti).

---

## PASSO 5 — Prova che funziona (2 minuti)

**a) Attiva le notifiche sul telefono**
Apri `https://seminario2app.vercel.app` → **Profilo** → scheda **Notifiche** → **Attiva le notifiche** → *Consenti*.
Se compare «Notifiche attive», il telefono è registrato.

**b) Verifica che l'invio risponda**
Dal computer, nel terminale:

```
curl -X POST https://seminario2app.vercel.app/api/notify -H "x-notify-token: seminario-notify-2026" -H "Content-Type: application/json" -d "{\"title\":\"Prova\",\"body\":\"Se leggi questo, le notifiche funzionano.\",\"url\":\"/comunicazione\"}"
```

Risposta attesa:

```json
{"ok":true,"inviate":1,"totali":1,"rimosse":0}
```

Se `inviate` è almeno 1, la notifica deve comparire sul telefono **anche con l'app chiusa**.

**c) Messaggi di errore e cosa significano**

| Risposta | Cosa fare |
| --- | --- |
| `401 Non autorizzato` | Il token nel comando non corrisponde a `NOTIFY_TOKEN` |
| `503 Notifiche non configurate` | Manca una delle chiavi VAPID: rifai il Passo 2 e ripeti il Redeploy |
| `503 Manca SUPABASE_SERVICE_ROLE_KEY` | Manca il Passo 3 |
| `{"ok":true,"inviate":0,"totali":0}` | Nessun telefono è ancora registrato: rifai il punto 5a |

---

## PASSO 6 — Attivazione su ogni telefono (una volta sola)

Ogni persona deve fare questo, dal proprio telefono:

1. Aprire l'app (o installarla dalla schermata Home)
2. **Profilo** → **Notifiche** → **Attiva le notifiche** → *Consenti*

Su **iPhone** le notifiche funzionano solo con l'app **installata dalla schermata Home** (iOS 16.4 o successivo): Safari → Condividi → *Aggiungi alla schermata Home*, poi apri l'icona e attiva le notifiche da lì.

Su **Android** (Chrome): se non arriva nulla, controlla *Impostazioni → App → Seminario → Notifiche* e assicurati che siano consentite.

---

## PASSO 7 — Notifiche automatiche (niente più comandi)

Perché la notifica parta **da sola** a ogni avviso pubblicato (Rettore o commissione), esegui l'ultima migrazione:

1. Apri `supabase/migrations/0006_notifiche_automatiche.sql`
2. Controlla le prime righe: `v_token` deve essere uguale al `NOTIFY_TOKEN` che hai messo su Vercel
3. Copia tutto → Supabase → **SQL Editor** → **New query** → incolla → **Run**
4. Atteso: `Success. No rows returned`

Da quel momento: pubblicazione avviso → notifica sul telefono di tutti, in pochi secondi. Nessun pulsante, nessun comando.

**Prova:** pubblica un avviso dall'app con il tuo telefono e controlla che arrivi agli altri. Se non arriva nulla, guarda la tabella `notification_log` su Supabase (Table Editor): se è vuota il trigger non è attivo, se ha righe con `status` diverso da `200` il problema è nella chiamata.

> Il trigger usa l'estensione `pg_net`, che Supabase fornisce già: la prima riga della migrazione la attiva automaticamente.

---

## Se vuoi rigenerare le chiavi

```
npx web-push generate-vapid-keys
```

Sostituisci i valori nel Passo 2 e rifai il Redeploy. **Attenzione:** cambiando le chiavi, tutti i telefoni devono riattivare le notifiche (Profilo → Notifiche → Disattiva, poi Attiva).

---

## Riepilogo delle variabili

```
NEXT_PUBLIC_VAPID_PUBLIC_KEY = BF-NLNQk4RP_sqs5yCc0lsCC0uRHDCpOMNm66_lKY7ia0qZFt-dM4NjVf6gbADtEVg6rf2XpyKbJN4fMpGh6_Y4
VAPID_PUBLIC_KEY             = BF-NLNQk4RP_sqs5yCc0lsCC0uRHDCpOMNm66_lKY7ia0qZFt-dM4NjVf6gbADtEVg6rf2XpyKbJN4fMpGh6_Y4
VAPID_PRIVATE_KEY            = W7DN0cHSoVRP5Vw3khETplEurugGxE5JIEGGJxzgH2U
VAPID_SUBJECT                = mailto:gaetano87ss@gmail.com
NOTIFY_TOKEN                 = seminario-notify-2026
SUPABASE_SERVICE_ROLE_KEY    = (da Supabase: Project Settings → API → service_role)
```

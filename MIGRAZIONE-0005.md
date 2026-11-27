# Migrazione 0005 — Documenti delle commissioni e notifiche

**Seminario Interdiocesano Regina Apostolorum** · Seminario 2.0
Ideazione e sviluppo: Gaetano Capuano

Questa migrazione aggiunge tre cose:

| | Cosa |
| --- | --- |
| **A** | **Documenti PDF** caricabili dalle commissioni (Liturgia, Lavanderia, Canto e Musica, Cucina e tutte le altre) e dal Rettore |
| **B** | **Avvisi pubblicabili dalle commissioni**, non solo dal Rettore |
| **C** | **Notifiche sul telefono** quando viene pubblicato un avviso |

---

## 1. Esegui la migrazione (2 minuti)

1. Apri **supabase.com** → progetto `hdzonhdtegrlsdkwawjs` → **SQL Editor** → **New query**
2. Apri il file `supabase/migrations/0005_documenti_e_notifiche.sql`, copia tutto
3. Incolla e premi **Run** — atteso: `Success. No rows returned`

Lo script è scritto per essere rieseguibile senza danni.

---

## 2. Documenti (già pronto, nessuna configurazione)

Nella pagina **Commissioni** di ogni commissione c'è la nuova scheda **Documenti**:

- **Carica** → titolo, file (PDF, Word, Excel o immagine, max 20 MB), descrizione
- Il **Rettore** può caricare su qualunque commissione, scegliendola nel form
- Chi ha caricato il file (o il Rettore) può eliminarlo
- Tutti i membri del seminario vedono il documento e lo aprono con un tocco

---

## 3. Notifiche sul telefono

### 3.1 Attivazione (da fare una volta per dispositivo)

Ogni persona, dal proprio telefono: **Profilo** → scheda **Notifiche** → **Attiva le notifiche** → *Consenti*.

Da quel momento compare un avviso sul telefono quando viene pubblicata una comunicazione.

> Su **iPhone** le notifiche funzionano solo se l'app è stata installata dalla schermata Home (iOS 16.4 o successivo).

### 3.2 Notifiche anche ad app chiusa — configurazione facoltativa

Senza questa configurazione le notifiche arrivano **con l'app aperta**. Per riceverle **anche ad app chiusa** servono tre variabili d'ambiente su Vercel:

1. Genera le chiavi (una volta sola, sul tuo computer con Node installato):

   ```
   npx web-push generate-vapid-keys
   ```

   Restituisce una **Public Key** e una **Private Key**.

2. Su Vercel → progetto `seminario2app` → **Settings** → **Environment Variables**, aggiungi:

   | Nome | Valore |
   | --- | --- |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | la Public Key |
   | `VAPID_PUBLIC_KEY` | la stessa Public Key |
   | `VAPID_PRIVATE_KEY` | la Private Key (**segreta**) |
   | `VAPID_SUBJECT` | `mailto:tuaemail@esempio.it` |
   | `NOTIFY_TOKEN` | una stringa lunga a piacere, es. `seminario-notify-2026` |

3. **Redeploy** (Deployments → ⋯ → Redeploy)

4. D'ora in poi, dopo ogni avviso pubblicato, chiama:

   ```
   POST https://seminario2app.vercel.app/api/notify
   x-notify-token: seminario-notify-2026
   Content-Type: application/json

   { "title": "Nuovo avviso", "body": "Testo breve", "url": "/comunicazione" }
   ```

   Risposta: `{ "ok": true, "inviate": 12, "totali": 14, "rimosse": 0 }`

---

## 4. Cosa è cambiato nel codice

| File | Novità |
| --- | --- |
| `supabase/migrations/0005_documenti_e_notifiche.sql` | tabelle `commission_documents` e `push_subscriptions`, avvisi dalle commissioni, Realtime su `notices` |
| `src/components/views/commission-documents-panel.tsx` | scheda Documenti nelle commissioni |
| `src/components/notification-settings.tsx` | attivazione notifiche dal Profilo |
| `src/components/panels/notices-panel.tsx` | avvisi dalle commissioni + notifica immediata |
| `src/app/api/notify/route.ts` | invio push a tutti i dispositivi |
| `public/sw.js` | ricezione push e apertura dell'avviso |

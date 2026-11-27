# Migrazione 0004 — Routine settimanale del calendario

Nuovo calendario: **i giorni della settimana con i loro orari fissi** (Lodi 7:00, S. Messa 7:30, ...).
Si imposta una volta e si ripete ogni settimana. Il Rettore può cambiarla; le variazioni di un singolo
giorno si aggiungono senza toccare la routine.

## 1. Eseguire la migrazione

1. Supabase → **SQL Editor** → **New query**
2. Incolla tutto il contenuto di `supabase/migrations/0004_orario_settimanale.sql`
3. **Run** → atteso `Success. No rows returned`

## 2. Come si usa nell'app

| Scheda | Cosa fa |
| --- | --- |
| **Settimana** | I 7 giorni con i rispettivi orari; il «+» su un giorno aggiunge un appuntamento valido solo per quella data |
| **Routine fissa** | Si sceglie un giorno (Lun…Dom) e si impostano i suoi orari; «Salva» vale per tutte le settimane |
| **Eventi** | Il vecchio calendario: eventi straordinari e di commissione |

L'orario di oggi compare anche nella **Home**.

## 3. Chi può cosa

| Azione | Rettore | Formatori / Padri Spirituali | Altri |
| --- | --- | --- | --- |
| Modificare la routine fissa | sì | no | no |
| Aggiungere un appuntamento valido solo per un giorno | sì | sì | no |
| Vedere l'orario | sì | sì | sì |

## 4. Tabelle create

- `schedule_templates` — la griglia settimanale (una riga per appuntamento, `weekday` 1 = lunedì … 7 = domenica)
- `schedule_overrides` — le eccezioni datate (`extra` = aggiunta, `override` = modifica, `canceled` = annullamento)
- `orario_effettivo(from, to)` — restituisce l'orario già unito, pronto da mostrare
- `imposta_giorno_orario(weekday, items)` — salva in blocco la giornata tipo (solo Rettore)

**Autore**: Gaetano Capuano — Seminario Interdiocesano Regina Apostolorum

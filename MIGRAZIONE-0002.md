# Migrazione 0002 — Cucù e iscrizione libera alle commissioni

Questa migrazione aggiunge due cose:

1. **Incarico Cucù** — il seminarista che lo sceglie in registrazione compare nella sezione «Cucù» (non è un ruolo e non ha password).
2. **Iscrizione libera alle commissioni** — chi dimentica una commissione in registrazione può aggiungerla da solo, senza aspettare il Rettore.

---

## 1. Eseguire la migrazione (2 minuti)

1. Apri **Supabase** → progetto `hdzonhdtegrlsdkwawjs` → **SQL Editor** → **New query**.
2. Apri il file `supabase/migrations/0002_cucu_e_commissioni.sql` e copiane **tutto** il contenuto.
3. Incolla nella finestra e premi **Run**.
4. Atteso: `Success. No rows returned`.

> Se compare `ERROR: function public.registra_utente(...) does not exist` è un errore del blocco di compatibilità finale: puoi ignorarlo, la funzione nuova è già stata creata dalle righe precedenti. Per verificare:
>
> ```sql
> select proname, pg_get_function_identity_arguments(oid) as args
> from pg_proc
> where proname = 'registra_utente';
> ```
> Deve restituire **una sola riga**, con `p_special jsonb` fra gli argomenti.

---

## 2. Il tuo caso: aggiungere «Mezzi di trasporto»

Ora lo puoi fare da solo, dall'app:

- **Profilo → Le mie commissioni → Iscrivimi** accanto a «Mezzi di trasporto», oppure
- **Commissioni → scegli la commissione → Iscrivimi** in alto a destra.

Se preferisci farlo via SQL:

```sql
insert into public.commission_members (commission_id, user_id, level)
select c.id, p.id, 'membro'
from public.commissions c, public.profiles p
where c.slug = 'mezzi-trasporto'
  and p.email = 'LA_TUA_EMAIL'
on conflict (commission_id, user_id) do update set level = excluded.level;
```

---

## 3. Cosa vede ciascuno

| Azione | Seminarista | Responsabile di commissione | Rettore | Vescovo | Sviluppatore |
| --- | --- | --- | --- | --- | --- |
| Iscriversi a una commissione | sì (livello «membro») | sì | sì | sì | sì |
| Uscire da una commissione | sì (solo sé stesso) | sì | sì | sì | sì |
| Cambiare il livello di qualcuno | no | solo nella propria commissione | tutte | no | no |
| Aggiungere/rimuovere altre persone | no | solo nella propria | tutte | no | no |
| Nominare il Cucù | no | no | sì | sì | sì |

Il database impone tutto questo con le policy RLS: chi non ha i permessi non può aggirare l'interfaccia.

---

## 4. Come funziona il Cucù

1. In registrazione, sotto le commissioni, c'è la casella **Cucù** (solo per seminaristi e sviluppatori).
2. Chi la spunta diventa il responsabile dell'incarico: il suo nome appare subito nella pagina **Cucù**.
3. La pagina **Cucù** è nel menu laterale, sotto *Commissioni*.
4. Il Rettore (o il Vescovo, o lo sviluppatore) può da lì **nominare un altro seminarista** o **rimuovere l'incarico**, quando il vecchio incaricato termina il servizio.
5. I messaggi WhatsApp li invia il responsabile in autonomia: l'app serve a sapere con certezza *chi* è, non a spedirli.

---

## 5. Dopo la migrazione

- Nessuna variabile d'ambiente nuova.
- Nessun nuovo secret GitHub.
- Il deploy su Vercel è già fatto: appena esegui il SQL, la pagina `/cucu` funziona.

**Autore**: Gaetano Capuano — Seminario Interdiocesano di Catania

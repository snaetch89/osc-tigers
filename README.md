# OSC Flag Tigers

Web-App für Trainingsbeteiligung, Game Days, Lineups, Scores und Season Stats der OSC Flag Tigers.
Oberfläche auf Englisch, optimiert fürs Handy (lässt sich zum Startbildschirm hinzufügen).

## Ansehen und bearbeiten

- **Ansehen:** Jeder mit dem Link, ohne Anmeldung.
- **Bearbeiten:** Dreimal schnell auf den Tigerkopf tippen (oben links oder auf der Startseite) oder `/#/coach` öffnen, dann das Passwort eingeben. Die Anmeldung gilt auf dem Gerät 30 Tage.

Im Edit Mode schaltet der Knopf neben „Exit edit mode“ für alle zwischen Summer Mode und Winter Mode um.

Das Passwort wird in der Datenbank geprüft und liegt dort nur als Hash. Es steht weder in diesem Repository noch im Browser-Code. Ohne gültige Anmeldung lehnt die Datenbank jeden Schreibzugriff ab.

### Passwort ändern

Im Supabase-Dashboard unter „SQL Editor“ ausführen:

```sql
insert into private.editor_secret (password_hash)
values (extensions.crypt('NEUES-PASSWORT', extensions.gen_salt('bf', 10)))
on conflict (id) do update set password_hash = excluded.password_hash;
delete from private.edit_sessions; -- meldet alle Geräte ab
```

## So wird gerechnet

Alle Regeln stehen in `src/model.ts`, die Tests in `src/model.test.ts`.

- **Trainingsbeteiligung:** besuchte Trainings geteilt durch alle Trainings, bei denen Anwesenheit eingetragen ist. Game Days zählen getrennt. Wer später dazukommt, wird ab dem Datum „Count attendance from“ gerechnet.
- **Künftige Events** zählen erst ab ihrem Datum, auch wenn schon Spieler eingetragen sind.
- **Practice-Standards:** Titel, Startzeit und Locations stehen ebenfalls in `src/model.ts`.
- **Team, Offense, Defense:** alle besuchten Trainings geteilt durch alle möglichen. All-Purpose-Spieler zählen für Offense und Defense.
- **Lange nicht da:** hervorgehoben ab 4 Wochen ohne Training, sofern in dieser Zeit Trainings stattfanden.
- **Bilanz:** Ein Spiel zählt erst nach „Finish game“. Bei einem Sieg läuft die Sieger-Animation auf jedem Gerät, das die App gerade offen hat.
- **Total Points:** Touchdown-Catch 6, Two-Point-Conversion 2, jeweils für den Spieler, der punktet (`POINTS` in `src/model.ts`).

## Entwicklung

```sh
npm install
npm run dev      # lokal starten (nutzt die echte Datenbank)
npm test
npm run build
```

React und Vite auf Vercel, Postgres auf Supabase. Schema und Zugriffsregeln liegen in `supabase/migrations`. Für eine andere Datenbank `VITE_SUPABASE_URL` und `VITE_SUPABASE_KEY` setzen.

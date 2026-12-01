# DemoDeployWebsite

Een kleine Node.js-website met registratie, inloggen en uitloggen. Gebruikers en sessies worden in PostgreSQL bewaard; de site is bedoeld voor Neon en Render.

## Lokaal starten

1. Installeer Node.js 20 of hoger.
2. Maak in Neon een database en kopieer de **pooled connection string**. Gebruik SSL (`sslmode=require`).
3. Kopieer `.env.example` naar `.env` en vul `DATABASE_URL` in. Vervang `SESSION_SECRET` door een willekeurige geheime waarde van minimaal 32 bytes. Bijvoorbeeld: `openssl rand -base64 32`.
4. Voer in de projectmap `npm ci` uit en daarna `npm start`.
5. Open <http://localhost:3000>.

De applicatie maakt bij het opstarten de tabel `users` aan. De sessietabel wordt automatisch aangemaakt bij het eerste gebruik. De databasegebruiker moet tabellen mogen aanmaken.

## Publiceren op Render

1. Push deze repository naar GitHub.
2. Maak een Neon-project aan en kopieer de pooled connection string met SSL ingeschakeld.
3. Kies in Render **New > Blueprint** en selecteer deze GitHub-repository.
4. Vul bij de Blueprint-variabele `DATABASE_URL` de Neon connection string in. Render genereert `SESSION_SECRET` automatisch.
5. Laat Render de Blueprint aanmaken en wacht tot de deployment gezond is. De website is daarna beschikbaar op de Render-URL.

`render.yaml` bevat de webservice, Node-startopdracht en health check. De database draait bij Neon; Render ontvangt de database-URL als geheime omgevingsvariabele. Het gratis Render-plan kan de service laten slapen bij inactiviteit.

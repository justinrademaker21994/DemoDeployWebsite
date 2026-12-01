# Demo Deploy Website

Een kleine Node.js-website met gebruikersregistratie, inloggen en PostgreSQL-opslag. De database wordt bij het starten automatisch aangemaakt als die nog niet bestaat. Wachtwoorden worden gehasht opgeslagen; ingelogde sessies worden in PostgreSQL bewaard.

## Lokaal starten

1. Installeer Node.js 20 of hoger.
2. Maak in Neon een database aan en kopieer de connection string (met SSL).
3. Kopieer `.env.example` naar `.env` en vul `DATABASE_URL` in. Vervang `SESSION_SECRET` door een lange, willekeurige waarde.
4. Voer `npm install` uit.
5. Voer `npm start` uit en open `http://localhost:3000`.

`.env` bevat geheimen en wordt niet naar Git opgeslagen.

## Publiceren op Render

1. Push deze repository naar GitHub.
2. Maak een Neon-project aan, kies de gewenste regio en kopieer de PostgreSQL connection string. Bewaar deze als geheim.
3. Kies in Render **New > Blueprint**, selecteer deze GitHub-repository en laat Render `render.yaml` verwerken.
4. Voer bij de gevraagde `DATABASE_URL`-waarde de Neon connection string in. Render genereert `SESSION_SECRET` automatisch.
5. Start de deployment. Render bouwt met `npm install` en start met `npm start`; de app maakt de benodigde tabellen aan.
6. Open de Render-URL en maak via **Account maken** het eerste account aan.

Wijzig `DATABASE_URL` en `SESSION_SECRET` uitsluitend via de Environment-instellingen van Render; commit ze nooit naar Git. Gebruik voor productie een unieke database en bewaar een back-up van de Neon-data.

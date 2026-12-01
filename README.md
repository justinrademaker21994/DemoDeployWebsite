# DemoDeployWebsite

Een dynamische website met accountregistratie en inloggen. Gebruikers en sessies
worden opgeslagen in PostgreSQL. De app is bedoeld voor Neon (database) en Render
(Node-webservice).

## Lokaal starten

1. Installeer Node.js 20 of hoger en maak een PostgreSQL-database aan.
2. Kopieer `.env.example` naar `.env`.
3. Vul `DATABASE_URL` in met de connection string van je database en stel
   `SESSION_SECRET` in op een willekeurige geheime waarde.
4. Voer `npm install` en daarna `npm start` uit.
5. Open <http://localhost:3000>. De tabellen worden bij het starten aangemaakt.

Genereer bijvoorbeeld een sessiegeheim met `openssl rand -base64 32`.
De `.env`-file bevat geheimen en wordt niet naar Git gepusht.

## Publiceren met Neon en Render

1. Maak een Neon-project en database aan. Kopieer de connection string uit de
   Neon-console; gebruik bij voorkeur de pooled connection string met SSL.
2. Push deze repository naar GitHub.
3. Maak in Render een **Web Service** aan en koppel de GitHub-repository.
4. Gebruik `npm install` als build command en `npm start` als start command.
5. Stel in Render bij **Environment** de volgende variabelen in:
   - `DATABASE_URL`: de Neon connection string.
   - `SESSION_SECRET`: een unieke geheime waarde, bijvoorbeeld gegenereerd met
     `openssl rand -base64 32`.
   - `NODE_ENV`: `production`.
6. Deploy de service. Render levert de `PORT`-variabele automatisch aan; de app
   luistert daarop. Bij de eerste start maakt de app de gebruikerstabel aan.
7. Open de Render-URL en maak een account aan via **Account maken**.

Gebruik nooit de Neon connection string of sessiesleutel in frontendcode of in
een publieke GitHub-repository. Om lokaal te testen met Neon kun je dezelfde
`DATABASE_URL` in je lokale `.env` zetten.

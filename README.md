# DemoDeployWebsite

Een responsive Studio Noord-demo met een dashboard, projecten, planning, teamupdates en accountregistratie. De dashboardinhoud is mockdata; accounts en sessies worden in PostgreSQL bewaard.

## Lokaal starten

### Makkelijkste manier: Docker

1. Installeer Docker Desktop of Docker Compose.
2. Voer in de projectmap `npm run local` uit.
3. Open <http://localhost:3000>.

De lokale PostgreSQL-database en website starten samen via Docker Compose. De databasegegevens worden in een Docker-volume bewaard. Stop alles met `docker compose down`; verwijder ook het volume met `docker compose down -v` als je opnieuw wilt beginnen.

De website is ook als progressive web app installeerbaar. Open hem in een ondersteunde browser op HTTP/HTTPS; op localhost werkt installatie en updates meteen. Via het browsermenu kun je de app installeren.

De demo is gemaakt om mobiel te testen: gebruik het menu linksboven voor de zijbalk, de navigatiebalk onderaan voor snelle links, en probeer zoeken, projectfilters en de interactieve takenlijst.

### Zonder Docker

1. Installeer Node.js 20 of hoger.
2. Installeer PostgreSQL 16 of hoger en maak een lokale database aan.
3. Kopieer `.env.example` naar `.env` en vul `DATABASE_URL` in met je lokale PostgreSQL-connection string.
4. Vervang `SESSION_SECRET` door een willekeurige geheime waarde van minimaal 32 bytes. Bijvoorbeeld: `openssl rand -base64 32`.
5. Voer in de projectmap `npm ci` uit en daarna `npm start`.
6. Open <http://localhost:3000>.

De applicatie maakt bij het opstarten de tabel `users` aan. De sessietabel wordt automatisch aangemaakt bij het eerste gebruik. De databasegebruiker moet tabellen mogen aanmaken.

## Publiceren op Render

1. Push deze repository naar GitHub.
2. Maak een Neon-project aan en kopieer de pooled connection string met SSL ingeschakeld.
3. Kies in Render **New > Blueprint** en selecteer deze GitHub-repository.
4. Vul bij de Blueprint-variabele `DATABASE_URL` de Neon connection string in. Render genereert `SESSION_SECRET` automatisch.
5. Laat Render de Blueprint aanmaken en wacht tot de deployment gezond is. De website is daarna beschikbaar op de Render-URL.

`render.yaml` bevat de webservice, Node-startopdracht en health check. De database draait bij Neon; Render ontvangt de database-URL als geheime omgevingsvariabele. Het gratis Render-plan kan de service laten slapen bij inactiviteit.

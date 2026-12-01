const path = require("node:path");
const express = require("express");
const session = require("express-session");
const connectPgSimple = require("connect-pg-simple");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const { Pool } = require("pg");

const requiredEnvironment = ["DATABASE_URL", "SESSION_SECRET"];
const missingEnvironment = requiredEnvironment.filter((name) => !process.env[name]);

if (missingEnvironment.length > 0) {
  throw new Error(`Missing required environment variables: ${missingEnvironment.join(", ")}`);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
const PgSession = connectPgSimple(session);
const isProduction = process.env.NODE_ENV === "production";

app.set("trust proxy", 1);
app.use(express.json({ limit: "10kb" }));
app.use(
  session({
    name: "demo.sid",
    store: new PgSession({ pool, createTableIfMissing: true, ttl: 7 * 24 * 60 * 60 }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      maxAge: 7 * 24 * 60 * 60 * 1000
    }
  })
);

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Te veel pogingen. Wacht 15 minuten en probeer het opnieuw." }
});

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validPassword(password) {
  return typeof password === "string"
    && password.length >= 10
    && Buffer.byteLength(password, "utf8") <= 72;
}

function establishSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = user.id;
      req.session.save((saveError) => {
        if (saveError) return reject(saveError);
        resolve();
      });
    });
  });
}

app.post("/api/auth/register", authRateLimit, async (req, res, next) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;

  if (name.length < 1 || name.length > 80) {
    return res.status(400).json({ error: "Vul een naam in van maximaal 80 tekens." });
  }
  if (!validEmail(email)) {
    return res.status(400).json({ error: "Vul een geldig e-mailadres in." });
  }
  if (!validPassword(password)) {
    return res.status(400).json({ error: "Kies een wachtwoord van minimaal 10 tekens (maximaal 72 bytes)." });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    let result;
    try {
      result = await pool.query(
        "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
        [name, email, passwordHash]
      );
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({ error: "Er bestaat al een account met dit e-mailadres." });
      }
      throw error;
    }
    const user = result.rows[0];
    await establishSession(req, user);
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/auth/login", authRateLimit, async (req, res, next) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;

  if (!validEmail(email) || typeof password !== "string" || password.length === 0 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Vul een geldig e-mailadres en wachtwoord in." });
  }

  try {
    const result = await pool.query(
      "SELECT id, name, email, password_hash FROM users WHERE email = $1",
      [email]
    );
    const user = result.rows[0];
    const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false;
    if (!passwordMatches) {
      return res.status(401).json({ error: "E-mailadres of wachtwoord is onjuist." });
    }

    await establishSession(req, user);
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/auth/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("demo.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction
    });
    return res.sendStatus(204);
  });
});

app.get("/api/me", async (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: "Niet ingelogd." });

  try {
    const result = await pool.query(
      "SELECT id, name, email FROM users WHERE id = $1",
      [req.session.userId]
    );
    const user = result.rows[0];
    if (!user) {
      return req.session.destroy((error) => {
        if (error) return next(error);
        return res.status(401).json({ error: "Niet ingelogd." });
      });
    }
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use((error, req, res, next) => {
  console.error("Request failed:", error);
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Ongeldige aanvraag." });
  }
  return res.status(500).json({ error: "Er ging iets mis op de server. Probeer het later opnieuw." });
});

async function start() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Website luistert op poort ${port}`);
  });
}

start().catch((error) => {
  console.error("Website starten is mislukt:", error);
  process.exitCode = 1;
});

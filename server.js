require("dotenv").config();

const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const connectPgSimple = require("connect-pg-simple");
const { Pool } = require("pg");
const rateLimit = require("express-rate-limit");

const requiredEnvironment = ["DATABASE_URL", "SESSION_SECRET"];
for (const name of requiredEnvironment) {
  if (!process.env[name]) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
}
if (process.env.SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET must be at least 32 characters long.");
}

const isProduction = process.env.NODE_ENV === "production";
const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const PgSessionStore = connectPgSimple(session);

if (isProduction) {
  app.set("trust proxy", 1);
}

app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(
  session({
    store: new PgSessionStore({
      pool,
      createTableIfMissing: true,
    }),
    name: "sessionId",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Te veel pogingen. Probeer het over 15 minuten opnieuw." },
});

function validateCredentials({ email, password }) {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return "Vul een geldig e-mailadres in.";
  }
  if (typeof password !== "string" || Buffer.byteLength(password, "utf8") > 72) {
    return "Je wachtwoord mag maximaal 72 bytes lang zijn.";
  }
  return null;
}

function establishSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        reject(error);
        return;
      }
      req.session.userId = userId;
      req.session.save((saveError) => {
        if (saveError) {
          reject(saveError);
          return;
        }
        resolve();
      });
    });
  });
}

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/app.js", (_req, res) => {
  res.sendFile(path.join(__dirname, "app.js"));
});

app.get("/styles.css", (_req, res) => {
  res.sendFile(path.join(__dirname, "styles.css"));
});

app.post("/api/register", authLimiter, async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const { password } = body;

  if (!name || name.length > 100) {
    return res.status(400).json({ error: "Vul een naam in van maximaal 100 tekens." });
  }
  const validationError = validateCredentials({ email, password });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Je wachtwoord moet minimaal 8 tekens lang zijn." });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name",
      [name, email, passwordHash],
    );
    const user = result.rows[0];
    await establishSession(req, user.id);
    return res.status(201).json({ user });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Er bestaat al een account met dit e-mailadres." });
    }
    throw error;
  }
});

app.post("/api/login", authLimiter, async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const { password } = body;
  const validationError = validateCredentials({ email, password });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const result = await pool.query(
    "SELECT id, name, password_hash FROM users WHERE email = $1",
    [email],
  );
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "E-mailadres of wachtwoord is onjuist." });
  }

  await establishSession(req, user.id);
  return res.json({ user: { id: user.id, name: user.name } });
});

app.get("/api/me", async (req, res) => {
  if (!req.session.userId) {
    return res.json({ user: null });
  }

  const result = await pool.query("SELECT id, name FROM users WHERE id = $1", [req.session.userId]);
  return res.json({ user: result.rows[0] || null });
});

app.post("/api/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }
    res.clearCookie("sessionId", { path: "/" });
    res.status(204).end();
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) {
    return;
  }
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Ongeldige JSON-aanvraag." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "De aanvraag is te groot." });
  }
  res.status(500).json({ error: "Er ging iets mis. Probeer het later opnieuw." });
});

async function start() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server luistert op poort ${port}`);
  });
}

start().catch((error) => {
  console.error("De server kon niet starten:", error);
  process.exitCode = 1;
});

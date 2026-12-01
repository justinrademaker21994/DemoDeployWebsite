require("dotenv").config();

const crypto = require("node:crypto");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const connectPgSimple = require("connect-pg-simple");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const session = require("express-session");
const helmet = require("helmet");
const { Pool } = require("pg");

const requiredEnvironment = ["DATABASE_URL", "SESSION_SECRET"];
for (const key of requiredEnvironment) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}
if (Buffer.byteLength(process.env.SESSION_SECRET) < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 bytes.");
}

const isProduction = process.env.NODE_ENV === "production";
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const PgSession = connectPgSimple(session);
const app = express();
const dummyPasswordHash = bcrypt.hashSync("invalid-login-dummy-password", 12);

if (isProduction) {
  app.set("trust proxy", 1);
}

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public"), { index: false, maxAge: "1h" }));
app.use(
  session({
    name: "demo.sid",
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }),
);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/health", async (req, res) => {
  await pool.query("SELECT 1");
  res.status(200).json({ status: "ok" });
});

app.get("/api/me", (req, res) => {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  res.set("Cache-Control", "no-store");
  res.json({
    user: req.session.user || null,
    csrfToken: req.session.csrfToken,
  });
});

function requireCsrf(req, res, next) {
  const submittedToken = req.get("X-CSRF-Token");
  const expectedToken = req.session.csrfToken;
  if (typeof submittedToken !== "string" || typeof expectedToken !== "string") {
    return res.status(403).json({ error: "Je sessie is verlopen. Vernieuw de pagina en probeer het opnieuw." });
  }
  const submittedBuffer = Buffer.from(submittedToken);
  const expectedBuffer = Buffer.from(expectedToken);
  if (
    submittedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(submittedBuffer, expectedBuffer)
  ) {
    return res.status(403).json({ error: "Je sessie is verlopen. Vernieuw de pagina en probeer het opnieuw." });
  }
  next();
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Te veel pogingen. Probeer het over 15 minuten opnieuw." },
});
app.use("/api/auth", authLimiter);

function validEmail(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function validPassword(value) {
  return (
    typeof value === "string" &&
    Buffer.byteLength(value, "utf8") >= 8 &&
    Buffer.byteLength(value, "utf8") <= 72
  );
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

async function signIn(req, user) {
  await regenerateSession(req);
  req.session.user = { id: user.id, name: user.name };
  req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  await saveSession(req);
}

app.post("/api/auth/register", requireCsrf, async (req, res) => {
  const { name, email, password } = req.body;
  const cleanName = typeof name === "string" ? name.trim() : "";

  if (!cleanName || cleanName.length > 80) {
    return res.status(400).json({ error: "Vul een naam in van maximaal 80 tekens." });
  }
  if (!validEmail(email)) {
    return res.status(400).json({ error: "Vul een geldig e-mailadres in." });
  }
  if (!validPassword(password)) {
    return res.status(400).json({ error: "Gebruik een wachtwoord van minimaal 8 tekens." });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name",
      [cleanName, normalizedEmail, passwordHash],
    );
    user = result.rows[0];
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Er bestaat al een account met dit e-mailadres." });
    }
    throw error;
  }

  await signIn(req, user);
  res.status(201).json({
    user,
    csrfToken: req.session.csrfToken,
  });
});

app.post("/api/auth/login", requireCsrf, async (req, res) => {
  const { email, password } = req.body;
  if (!validEmail(email) || !validPassword(password)) {
    return res.status(400).json({ error: "Vul een geldig e-mailadres en wachtwoord in." });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const result = await pool.query(
    "SELECT id, name, password_hash FROM users WHERE email = $1",
    [normalizedEmail],
  );
  const user = result.rows[0];
  const passwordMatches = await bcrypt.compare(password, user?.password_hash || dummyPasswordHash);

  if (!user || !passwordMatches) {
    return res.status(401).json({ error: "E-mailadres of wachtwoord is onjuist." });
  }

  const publicUser = { id: user.id, name: user.name };
  await signIn(req, publicUser);
  res.json({
    user: publicUser,
    csrfToken: req.session.csrfToken,
  });
});

app.post("/api/auth/logout", requireCsrf, async (req, res) => {
  await new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });
  res.clearCookie("demo.sid", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
  res.json({ ok: true });
});

app.use((error, req, res, next) => {
  console.error("Request failed:", error);
  if (res.headersSent) {
    return next(error);
  }
  res.status(500).json({ error: "Er is iets misgegaan. Probeer het later opnieuw." });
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
  const server = app.listen(port, () => {
    console.log(`Website luistert op poort ${port}.`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(() => {
        pool.end().catch((error) => {
          console.error("Could not close the database pool:", error);
          process.exitCode = 1;
        });
      });
    });
  }
}

start().catch(async (error) => {
  console.error("Could not start the website:", error);
  await pool.end();
  process.exitCode = 1;
});

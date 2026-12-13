const loading = document.querySelector("#loading");
const authCard = document.querySelector("#auth-card");
const welcomeCard = document.querySelector("#welcome-card");
const authForm = document.querySelector("#auth-form");
const formHeading = document.querySelector("#form-heading");
const nameLabel = document.querySelector("#name-label");
const nameInput = document.querySelector("#name");
const passwordInput = document.querySelector("#password");
const submitButton = document.querySelector("#submit-button");
const modeToggle = document.querySelector("#mode-toggle");
const statusMessage = document.querySelector("#status");
const welcomeHeading = document.querySelector("#welcome-heading");
const welcomeStatus = document.querySelector("#welcome-status");
const logoutButton = document.querySelector("#logout-button");

let csrfToken = "";
let registering = false;

function showStatus(element, message = "") {
  element.textContent = message;
}

function showUser(user) {
  loading.hidden = true;
  authCard.hidden = Boolean(user);
  welcomeCard.hidden = !user;

  if (user) {
    welcomeHeading.textContent = `Welkom ${user.name}!`;
  }
}

function setMode(isRegistering) {
  registering = isRegistering;
  nameLabel.hidden = !registering;
  nameInput.hidden = !registering;
  nameInput.required = registering;
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  passwordInput.minLength = registering ? 8 : 1;
  formHeading.textContent = registering ? "Maak een account aan" : "Log in op je account";
  submitButton.textContent = registering ? "Account aanmaken" : "Inloggen";
  modeToggle.textContent = registering
    ? "Heb je al een account? Inloggen"
    : "Nog geen account? Account aanmaken";
  showStatus(statusMessage);
}

async function readJson(response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Er ging iets mis. Probeer het opnieuw.");
  }
  return data;
}

async function loadCurrentUser() {
  const response = await fetch("/api/me");
  const data = await readJson(response);
  csrfToken = data.csrfToken;
  showUser(data.user);
}

modeToggle.addEventListener("click", () => setMode(!registering));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showStatus(statusMessage);
  submitButton.disabled = true;

  const formData = new FormData(authForm);
  const body = {
    email: formData.get("email"),
    password: formData.get("password"),
  };
  if (registering) {
    body.name = formData.get("name");
  }

  try {
    const response = await fetch(`/api/auth/${registering ? "register" : "login"}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify(body),
    });
    const data = await readJson(response);
    csrfToken = data.csrfToken;
    authForm.reset();
    showUser(data.user);
  } catch (error) {
    showStatus(statusMessage, error.message);
  } finally {
    submitButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  showStatus(welcomeStatus);

  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "X-CSRF-Token": csrfToken },
    });
    await readJson(response);
    await loadCurrentUser();
  } catch (error) {
    showStatus(welcomeStatus, error.message);
  } finally {
    logoutButton.disabled = false;
  }
});

loadCurrentUser().catch((error) => {
  loading.hidden = true;
  authCard.hidden = false;
  showStatus(statusMessage, error.message);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("Service worker registratie mislukt:", error);
    });
  });
}

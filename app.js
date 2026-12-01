const form = document.querySelector("#auth-form");
const nameField = document.querySelector("#name-field");
const nameInput = document.querySelector("#name");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const message = document.querySelector("#message");
const submitButton = document.querySelector("#submit-button");
const toggleModeButton = document.querySelector("#toggle-mode");
const formIntro = document.querySelector("#form-intro");
const switchMode = document.querySelector("#switch-mode");
const welcomePanel = document.querySelector("#welcome-panel");
const welcomeMessage = document.querySelector("#welcome-message");
const logoutButton = document.querySelector("#logout-button");

let mode = "login";

function showMessage(text, isError = true) {
  message.textContent = text;
  message.classList.toggle("error", isError);
  message.classList.toggle("success", !isError);
}

function showWelcome(user) {
  form.hidden = true;
  switchMode.hidden = true;
  formIntro.hidden = true;
  welcomePanel.hidden = false;
  welcomeMessage.textContent = `Welkom ${user.name}!`;
  document.querySelector("#page-title").textContent = "Fijn dat je er bent";
}

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === "register";
  nameField.hidden = !registering;
  nameInput.required = registering;
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  passwordInput.minLength = registering ? 8 : 1;
  submitButton.textContent = registering ? "Account maken" : "Inloggen";
  formIntro.textContent = registering
    ? "Maak een account aan om verder te gaan."
    : "Log in op je account om verder te gaan.";
  switchMode.firstChild.textContent = registering ? "Heb je al een account? " : "Nog geen account? ";
  toggleModeButton.textContent = registering ? "Inloggen" : "Account maken";
  showMessage("");
}

toggleModeButton.addEventListener("click", () => {
  setMode(mode === "login" ? "register" : "login");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage("");
  submitButton.disabled = true;

  const payload = {
    email: emailInput.value.trim(),
    password: passwordInput.value,
  };
  if (mode === "register") {
    payload.name = nameInput.value.trim();
  }

  try {
    const response = await fetch(`/api/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      showMessage(result.error || "Er ging iets mis. Probeer het opnieuw.");
      return;
    }

    passwordInput.value = "";
    showWelcome(result.user);
  } catch {
    showMessage("De server is niet bereikbaar. Probeer het later opnieuw.");
  } finally {
    submitButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    const response = await fetch("/api/logout", { method: "POST" });
    if (!response.ok) {
      showMessage("Uitloggen is niet gelukt. Probeer het opnieuw.");
      return;
    }
    welcomePanel.hidden = true;
    form.hidden = false;
    switchMode.hidden = false;
    formIntro.hidden = false;
    document.querySelector("#page-title").textContent = "Welkom";
    setMode("login");
  } catch {
    showMessage("De server is niet bereikbaar. Probeer het later opnieuw.");
  } finally {
    logoutButton.disabled = false;
  }
});

async function loadCurrentUser() {
  try {
    const response = await fetch("/api/me");
    if (!response.ok) {
      showMessage("Je sessie kon niet worden gecontroleerd. Vernieuw de pagina.");
      return;
    }
    const result = await response.json();
    if (result.user) {
      showWelcome(result.user);
    }
  } catch {
    showMessage("De server is niet bereikbaar. Vernieuw de pagina.");
  }
}

loadCurrentUser();

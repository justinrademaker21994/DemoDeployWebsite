const appShell = document.querySelector("#app-shell");
const sidebar = document.querySelector("#sidebar");
const menuToggle = document.querySelector("#menu-toggle");
const sidebarBackdrop = document.querySelector("#sidebar-backdrop");
const accountDialog = document.querySelector("#account-dialog");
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
const notificationPopover = document.querySelector("#notification-popover");
const notificationToggle = document.querySelector("#notifications-toggle");
const searchBox = document.querySelector(".search-box");
const searchInput = document.querySelector("#site-search");
const searchStatus = document.querySelector("#search-status");
const toast = document.querySelector("#toast");

let csrfToken = "";
let registering = false;
let toastTimeout;

function showStatus(element, message = "") {
  element.textContent = message;
}

function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function showUser(user) {
  authCard.hidden = Boolean(user);
  welcomeCard.hidden = !user;

  if (user) {
    welcomeHeading.textContent = `Welkom ${user.name}!`;
    document.querySelector("#profile-name").textContent = user.name;
    document.querySelector("#profile-role").textContent = "Ingelogd";
    document.querySelector("#top-avatar").textContent = initials(user.name);
    document.querySelector("#top-avatar").setAttribute("aria-label", `Account van ${user.name} openen`);
  } else {
    document.querySelector("#profile-name").textContent = "Jamie de Vries";
    document.querySelector("#profile-role").textContent = "Beheerder";
    document.querySelector("#top-avatar").textContent = "JD";
    document.querySelector("#top-avatar").setAttribute("aria-label", "Account openen");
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

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("visible"), 2800);
}

function setSidebarOpen(open) {
  appShell.classList.toggle("sidebar-open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Navigatie sluiten" : "Navigatie openen");
  document.body.style.overflow = open ? "hidden" : "";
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

function openAccount() {
  notificationPopover.hidden = true;
  notificationToggle.setAttribute("aria-expanded", "false");
  accountDialog.showModal();
}

menuToggle.addEventListener("click", () => {
  setSidebarOpen(!appShell.classList.contains("sidebar-open"));
});

sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));
sidebar.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => setSidebarOpen(false));
});

document.querySelector("#account-open").addEventListener("click", openAccount);
document.querySelector("#top-avatar").addEventListener("click", openAccount);
document.querySelector("#mobile-account-open").addEventListener("click", openAccount);
document.querySelector("#account-close").addEventListener("click", () => accountDialog.close());

accountDialog.addEventListener("click", (event) => {
  if (event.target === accountDialog) accountDialog.close();
});

document.querySelectorAll("[data-toast]").forEach((button) => {
  button.addEventListener("click", () => showToast(button.dataset.toast));
});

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
    showToast(registering ? "Je account is aangemaakt." : "Je bent ingelogd.");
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
    showToast("Je bent uitgelogd.");
  } catch (error) {
    showStatus(welcomeStatus, error.message);
  } finally {
    logoutButton.disabled = false;
  }
});

document.querySelectorAll(".filter-chip").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.classList.toggle("selected", chip === button);
    });
    document.querySelectorAll(".project-card").forEach((card) => {
      const matches = button.dataset.filter === "all" || card.dataset.category === button.dataset.filter;
      card.hidden = !matches;
    });
    searchInput.dispatchEvent(new Event("input"));
  });
});

searchInput.addEventListener("input", () => {
  const query = searchInput.value.trim().toLocaleLowerCase("nl");
  let visibleCount = 0;
  document.querySelectorAll("[data-searchable]").forEach((item) => {
    const matchesText = item.textContent.toLocaleLowerCase("nl").includes(query);
    const matchesCategory = !item.classList.contains("project-card") ||
      document.querySelector(".filter-chip.selected").dataset.filter === "all" ||
      item.dataset.category === document.querySelector(".filter-chip.selected").dataset.filter;
    item.hidden = !matchesText || !matchesCategory;
    if (!item.hidden) visibleCount += 1;
  });

  searchStatus.textContent = query && visibleCount === 0
    ? `Geen resultaten voor ${searchInput.value}.`
    : query
      ? `${visibleCount} resultaten gevonden.`
      : "";
});

document.querySelectorAll(".side-nav .nav-link, .mobile-nav a").forEach((link) => {
  link.addEventListener("click", () => {
    const target = link.getAttribute("href");
    document.querySelectorAll(".side-nav .nav-link").forEach((navLink) => {
      navLink.classList.toggle("active", navLink.getAttribute("href") === target);
    });
    document.querySelectorAll(".mobile-nav a").forEach((navLink) => {
      navLink.classList.toggle("selected", navLink.getAttribute("href") === target);
    });
  });
});

notificationToggle.addEventListener("click", () => {
  notificationPopover.hidden = !notificationPopover.hidden;
  notificationToggle.setAttribute("aria-expanded", String(!notificationPopover.hidden));
});

document.querySelector("#notifications-close").addEventListener("click", () => {
  notificationPopover.hidden = true;
  notificationToggle.setAttribute("aria-expanded", "false");
});

document.addEventListener("click", (event) => {
  if (
    !notificationPopover.hidden &&
    !notificationPopover.contains(event.target) &&
    !notificationToggle.contains(event.target)
  ) {
    notificationPopover.hidden = true;
    notificationToggle.setAttribute("aria-expanded", "false");
  }
});

searchBox.addEventListener("click", (event) => {
  if (window.matchMedia("(max-width: 650px)").matches) {
    if (event.target !== searchInput) searchBox.classList.add("search-open");
    searchInput.focus();
  }
});

document.addEventListener("click", (event) => {
  if (
    window.matchMedia("(max-width: 650px)").matches &&
    !searchBox.contains(event.target) &&
    !searchInput.value
  ) {
    searchBox.classList.remove("search-open");
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === "Escape" && appShell.classList.contains("sidebar-open")) {
    setSidebarOpen(false);
  }
});

loadCurrentUser().catch((error) => {
  console.error("Could not load the current user:", error);
  showToast("Accountgegevens niet beschikbaar. De demo blijft wel bruikbaar.");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("Service worker registratie mislukt:", error);
    });
  });
}

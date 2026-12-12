import { api } from "./api.js";

// Runs on every page: if someone is logged in, replace the "Log in" link in
// the header with their username and a Log out button.
async function showSignedInUser() {
  const loginLink = document.querySelector('.site-header nav a[href="/login.html"]');
  if (!loginLink) {
    return;
  }

  let user = null;
  try {
    const result = await api.get("/api/auth/me");
    user = result.user;
  } catch (err) {
    return;
  }
  if (!user) {
    return;
  }

  const name = document.createElement("span");
  name.className = "nav-user";
  name.textContent = user.username;

  const logoutButton = document.createElement("button");
  logoutButton.type = "button";
  logoutButton.className = "nav-logout";
  logoutButton.textContent = "Log out";
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
      await api.post("/api/auth/logout");
    } finally {
      window.location.href = "/login.html";
    }
  });

  loginLink.replaceWith(name, logoutButton);
}

showSignedInUser();

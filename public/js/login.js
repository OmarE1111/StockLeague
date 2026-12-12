import { api } from "./api.js";

const form = document.getElementById("login-form");
const identifierInput = document.getElementById("identifier");
const passwordInput = document.getElementById("password");
const submitButton = document.getElementById("auth-submit");
const message = document.getElementById("auth-message");

function showError(text) {
  message.textContent = text;
  message.className = "message error";
}

// Log in, then go to the dashboard. On failure, show the server's message
// and clear the password field.
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const identifier = identifierInput.value.trim();
  const password = passwordInput.value;

  if (identifier === "" || password === "") {
    showError("Enter your username or email and password.");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Logging in...";
  try {
    await api.post("/api/auth/login", { identifier, password });
    window.location.href = "/";
  } catch (err) {
    showError(err.message);
    passwordInput.value = "";
    passwordInput.focus();
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Log in";
  }
});

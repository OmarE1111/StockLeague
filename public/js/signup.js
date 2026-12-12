import { api } from "./api.js";

const form = document.getElementById("signup-form");
const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const confirmInput = document.getElementById("confirm-password");
const submitButton = document.getElementById("auth-submit");
const message = document.getElementById("auth-message");

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,40}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showError(text) {
  message.textContent = text;
  message.className = "message error";
}

// Same rules as the server, checked here first for instant feedback.
// Returns an error message, or "" when everything is valid.
function validate(username, email, password, confirmPassword) {
  if (!USERNAME_PATTERN.test(username)) {
    return "Username must be 3 to 40 letters, numbers or underscores.";
  }
  if (!EMAIL_PATTERN.test(email)) {
    return "Enter a valid email address.";
  }
  if (password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return "";
}

// Create the account; the server logs the new user in, then we go to the dashboard.
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = usernameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  const problem = validate(username, email, password, confirmInput.value);
  if (problem !== "") {
    showError(problem);
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Creating account...";
  try {
    await api.post("/api/auth/signup", { username, email, password });
    window.location.href = "/";
  } catch (err) {
    showError(err.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Sign up";
  }
});

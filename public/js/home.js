import { api } from "./api.js";

const app = document.getElementById("app");

async function showServerStatus() {
  const status = document.createElement("p");
  status.textContent = "Checking server...";
  app.appendChild(status);

  try {
    const health = await api.get("/api/health");
    status.textContent = `Server is up. Database: ${health.database}.`;
    status.className = "status-ok";
  } catch (err) {
    status.textContent = `Server problem: ${err.message}`;
    status.className = "status-error";
  }
}

showServerStatus();

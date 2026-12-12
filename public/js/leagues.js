import { api } from "./api.js";

// Leagues page. leagues.html shows create/join forms and your leagues;
// leagues.html?id=N shows one league's leaderboard.
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const el = {
  home: document.getElementById("leagues-home"),
  detail: document.getElementById("league-detail"),
  createForm: document.getElementById("create-form"),
  leagueName: document.getElementById("league-name"),
  leagueEnd: document.getElementById("league-end"),
  createBtn: document.getElementById("create-btn"),
  createMessage: document.getElementById("create-message"),
  joinForm: document.getElementById("join-form"),
  inviteCode: document.getElementById("invite-code"),
  joinBtn: document.getElementById("join-btn"),
  joinMessage: document.getElementById("join-message"),
  leaguesStatus: document.getElementById("leagues-status"),
  leaguesTable: document.getElementById("leagues-table"),
  leaguesBody: document.getElementById("leagues-body"),
  detailName: document.getElementById("detail-name"),
  detailDates: document.getElementById("detail-dates"),
  detailStatus: document.getElementById("detail-status"),
  detailCode: document.getElementById("detail-code"),
  copyCode: document.getElementById("copy-code"),
  leaderboardBody: document.getElementById("leaderboard-body"),
  leaderboardNote: document.getElementById("leaderboard-note"),
  pageError: document.getElementById("page-error"),
};

const STATUS_LABELS = {
  active: "Active",
  upcoming: "Starting soon",
  ended: "Ended",
};

function signedPercent(value) {
  if (value > 0) {
    return `+${value.toFixed(2)}%`;
  }
  return `${value.toFixed(2)}%`;
}

function gainClass(value) {
  if (value > 0) {
    return "gain";
  }
  if (value < 0) {
    return "loss";
  }
  return "";
}

function prettyDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isoDateFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) {
    td.className = className;
  }
  return td;
}

function setMessage(element, text, kind) {
  element.textContent = text;
  element.className = `message ${kind}`;
}

// Switches to a league's detail view by updating the URL (keeps Back working).
function openLeague(id) {
  const url = new URL(window.location.href);
  url.searchParams.set("id", String(id));
  window.history.pushState({}, "", url);
  showPage();
}

async function loadLeagues() {
  try {
    const leagues = await api.get("/api/leagues");
    el.leaguesBody.replaceChildren();
    if (leagues.length === 0) {
      el.leaguesStatus.textContent = "You're not in any leagues yet. Create one or join with an invite code.";
      el.leaguesStatus.classList.remove("hidden");
      el.leaguesTable.classList.add("hidden");
      return;
    }

    el.leaguesStatus.classList.add("hidden");
    el.leaguesTable.classList.remove("hidden");
    for (const league of leagues) {
      const row = document.createElement("tr");
      row.className = "clickable";
      row.addEventListener("click", () => openLeague(league.id));
      row.append(
        cell(league.name, "ticker"),
        cell(STATUS_LABELS[league.status]),
        cell(String(league.memberCount), "num"),
        cell(`#${league.yourRank}`, "num"),
        cell(signedPercent(league.yourReturnPercent), `num ${gainClass(league.yourReturnPercent)}`),
        cell(league.leader)
      );
      el.leaguesBody.appendChild(row);
    }
  } catch (err) {
    el.leaguesStatus.textContent = `Could not load leagues: ${err.message}`;
    el.leaguesStatus.className = "status-error";
  }
}

async function loadLeagueDetail(id) {
  el.leaderboardBody.replaceChildren();
  el.detailName.textContent = "Loading...";
  try {
    const { league, leaderboard } = await api.get(`/api/leagues/${encodeURIComponent(id)}`);
    el.detailName.textContent = league.name;
    el.detailDates.textContent = `${prettyDate(league.startDate)} to ${prettyDate(league.endDate)} · ${league.memberCount} members`;
    el.detailStatus.textContent = STATUS_LABELS[league.status];
    el.detailStatus.className = `status-pill ${league.status}`;
    el.detailCode.textContent = league.inviteCode;

    for (const entry of leaderboard) {
      const row = document.createElement("tr");
      let name = entry.username;
      if (entry.isYou) {
        row.className = "you";
        name = `${entry.username} (you)`;
      }
      row.append(
        cell(`#${entry.rank}`, "num"),
        cell(name, "ticker"),
        cell(money.format(entry.startingValue), "num"),
        cell(money.format(entry.currentValue), "num"),
        cell(signedPercent(entry.returnPercent), `num ${gainClass(entry.returnPercent)}`)
      );
      el.leaderboardBody.appendChild(row);
    }

    if (league.status === "ended") {
      el.leaderboardNote.textContent = "Final standings, using each player's value on the last day of the league.";
    } else {
      el.leaderboardNote.textContent = "Ranked by return since joining, using live prices.";
    }
    el.pageError.textContent = "";
  } catch (err) {
    el.detailName.textContent = "League unavailable";
    el.pageError.textContent = err.message;
  }
}

// Shows the list or the detail view, depending on ?id= in the URL.
function showPage() {
  const id = new URL(window.location.href).searchParams.get("id");
  if (id) {
    el.home.classList.add("hidden");
    el.detail.classList.remove("hidden");
    loadLeagueDetail(id);
  } else {
    el.detail.classList.add("hidden");
    el.home.classList.remove("hidden");
    el.pageError.textContent = "";
    loadLeagues();
  }
}

el.leagueEnd.value = isoDateFromToday(30);
el.leagueEnd.min = isoDateFromToday(1);

el.createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = el.leagueName.value.trim();
  if (name.length < 3) {
    setMessage(el.createMessage, "League name must be at least 3 characters.", "error");
    return;
  }
  if (el.leagueEnd.value === "") {
    setMessage(el.createMessage, "Pick an end date.", "error");
    return;
  }

  el.createBtn.disabled = true;
  try {
    const result = await api.post("/api/leagues", { name, endDate: el.leagueEnd.value });
    openLeague(result.league.id);
  } catch (err) {
    setMessage(el.createMessage, err.message, "error");
  } finally {
    el.createBtn.disabled = false;
  }
});

el.joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const inviteCode = el.inviteCode.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(inviteCode)) {
    setMessage(el.joinMessage, "Invite codes are 6 letters and numbers.", "error");
    return;
  }

  el.joinBtn.disabled = true;
  try {
    const result = await api.post("/api/leagues/join", { inviteCode });
    openLeague(result.league.id);
  } catch (err) {
    setMessage(el.joinMessage, err.message, "error");
  } finally {
    el.joinBtn.disabled = false;
  }
});

el.copyCode.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(el.detailCode.textContent);
    el.copyCode.textContent = "Copied";
  } catch (err) {
    el.copyCode.textContent = "Copy failed";
  }
  setTimeout(() => {
    el.copyCode.textContent = "Copy";
  }, 1500);
});

el.inviteCode.addEventListener("input", () => {
  el.inviteCode.value = el.inviteCode.value.toUpperCase();
});

window.addEventListener("popstate", showPage);

showPage();

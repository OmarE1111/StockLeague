// The one place every page talks to the server.
// Sends JSON, parses the JSON reply, turns error replies into thrown Errors
// with the server's message, and sends logged-out users to the login page.
async function request(method, url, body) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
  };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  let data = null;
  const text = await response.text();
  if (text) {
    data = JSON.parse(text);
  }

  const onAuthPage = window.location.pathname === "/login.html" || window.location.pathname === "/signup.html";
  if (response.status === 401 && !url.startsWith("/api/auth/") && !onAuthPage) {
    window.location.href = "/login.html";
    throw new Error("Please log in");
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    if (data && data.error) {
      message = data.error;
    }
    throw new Error(message);
  }

  return data;
}

// Shortcuts used by the pages: api.get(url), api.post(url, body), and so on.
export const api = {
  get(url) {
    return request("GET", url);
  },
  post(url, body) {
    return request("POST", url, body);
  },
  put(url, body) {
    return request("PUT", url, body);
  },
  delete(url) {
    return request("DELETE", url);
  },
};

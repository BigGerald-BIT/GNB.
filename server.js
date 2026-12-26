const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const API_BASE_URL = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 8000;
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request body is too large."), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return "Send between 1 and 40 messages.";
  }
  for (const message of messages) {
    if (
      !message ||
      !["user", "assistant"].includes(message.role) ||
      typeof message.content !== "string" ||
      message.content.trim().length === 0 ||
      message.content.length > MAX_MESSAGE_LENGTH
    ) {
      return "Each message needs a valid role and non-empty text of at most 8,000 characters.";
    }
  }
  if (messages[messages.length - 1].role !== "user") {
    return "The latest message must be from the user.";
  }
  return null;
}

async function handleChat(request, response) {
  if (!process.env.OPENAI_API_KEY) {
    sendJson(response, 503, { error: "AI isn't configured yet. Add OPENAI_API_KEY to your environment and restart the app." });
    return;
  }

  let body;
  try {
    body = await readJson(request);
  } catch (error) {
    if (!response.destroyed) sendJson(response, error.status || 400, { error: error.message });
    return;
  }

  const validationError = validateMessages(body && body.messages);
  if (validationError) {
    sendJson(response, 400, { error: validationError });
    return;
  }

  let upstream;
  try {
    upstream = await fetch(`${API_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: "You are Orbit, a thoughtful, helpful AI assistant. Be clear, warm, and accurate. If you are unsure, say so."
          },
          ...body.messages
        ],
        temperature: 0.7
      }),
      signal: AbortSignal.timeout(90_000)
    });
  } catch (error) {
    console.error("AI provider request failed:", error.message);
    sendJson(response, 502, { error: "Couldn't reach the AI provider. Check your connection and try again." });
    return;
  }

  let result;
  try {
    result = await upstream.json();
  } catch {
    sendJson(response, 502, { error: "The AI provider returned an unreadable response." });
    return;
  }

  if (!upstream.ok) {
    const providerMessage = result && result.error && result.error.message;
    console.error(`AI provider returned ${upstream.status}:`, providerMessage || "No error details");
    sendJson(response, 502, {
      error: upstream.status === 401
        ? "The AI provider rejected the API key. Check your server configuration."
        : providerMessage || `The AI provider returned an error (${upstream.status}).`
    });
    return;
  }

  const reply = result && result.choices && result.choices[0] &&
    result.choices[0].message && result.choices[0].message.content;
  if (typeof reply !== "string" || !reply.trim()) {
    sendJson(response, 502, { error: "The AI provider didn't return a text response." });
    return;
  }

  sendJson(response, 200, { reply, model: MODEL });
}

function serveStatic(request, response) {
  const pathname = new URL(request.url, "http://localhost").pathname;
  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(ROOT, `.${requestedPath}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) && filePath !== path.join(ROOT, "index.html")) {
    sendJson(response, 403, { error: "Forbidden." });
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(response, error.code === "ENOENT" ? 404 : 500, { error: error.code === "ENOENT" ? "Not found." : "Couldn't read the requested file." });
      return;
    }
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache"
    });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/api/status") {
    sendJson(response, 200, { ready: Boolean(process.env.OPENAI_API_KEY), model: MODEL });
    return;
  }
  if (request.method === "POST" && request.url === "/api/chat") {
    await handleChat(request, response);
    return;
  }
  if (request.method === "GET" && !request.url.startsWith("/api/")) {
    serveStatic(request, response);
    return;
  }
  sendJson(response, 404, { error: "Not found." });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Orbit is running at http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) {
    console.log("Set OPENAI_API_KEY to enable AI replies.");
  }
});

const STORAGE_KEY = "orbit.conversations.v1";
const ACTIVE_KEY = "orbit.activeConversation.v1";
const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 8000;

const elements = {
  chatForm: document.querySelector("#chatForm"),
  clearChat: document.querySelector("#clearChat"),
  closeSidebar: document.querySelector("#closeSidebar"),
  composer: document.querySelector("#messageInput"),
  connectionStatus: document.querySelector("#connectionStatus"),
  conversation: document.querySelector("#conversation"),
  historyList: document.querySelector("#historyList"),
  messages: document.querySelector("#messages"),
  modelName: document.querySelector("#modelName"),
  newChat: document.querySelector("#newChat"),
  openSidebar: document.querySelector("#openSidebar"),
  sendButton: document.querySelector("#sendButton"),
  sidebar: document.querySelector("#sidebar"),
  sidebarScrim: document.querySelector("#sidebarScrim"),
  statusDot: document.querySelector("#statusDot"),
  toast: document.querySelector("#toast"),
  welcome: document.querySelector("#welcome")
};

let conversations = loadConversations();
let activeId = localStorage.getItem(ACTIVE_KEY);
let sending = false;
let toastTimer;

function loadConversations() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) =>
      item && typeof item.id === "string" && Array.isArray(item.messages)
    );
  } catch {
    return [];
  }
}

function saveConversations() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
}

function createConversation() {
  const conversation = {
    id: crypto.randomUUID(),
    title: "New conversation",
    messages: [],
    updatedAt: Date.now()
  };
  conversations.unshift(conversation);
  activeId = conversation.id;
  saveConversations();
  localStorage.setItem(ACTIVE_KEY, activeId);
  return conversation;
}

function getActiveConversation() {
  return conversations.find((item) => item.id === activeId);
}

function setActiveConversation(id) {
  activeId = id;
  localStorage.setItem(ACTIVE_KEY, id);
  render();
  closeSidebar();
}

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.sidebarScrim.classList.remove("visible");
}

function openSidebar() {
  elements.sidebar.classList.add("open");
  elements.sidebarScrim.classList.add("visible");
}

function renderHistory() {
  elements.historyList.replaceChildren();
  if (conversations.length === 0) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "Your conversations will show up here.";
    elements.historyList.append(empty);
    return;
  }

  for (const conversation of conversations) {
    const button = document.createElement("button");
    button.className = `history-item${conversation.id === activeId ? " active" : ""}`;
    button.type = "button";
    button.title = conversation.title;
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.7-.9L4 20l1.9-4.1A7.5 7.5 0 1 1 20 11.5Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const title = document.createElement("span");
    title.textContent = conversation.title;
    button.append(title);
    button.addEventListener("click", () => setActiveConversation(conversation.id));
    elements.historyList.append(button);
  }
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function formatMessage(text) {
  const escaped = escapeHtml(text);
  const codeBlocks = [];
  let html = escaped.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, language, code) => {
    const index = codeBlocks.push(`<pre><code>${code.trim()}</code></pre>`) - 1;
    return `\u0000CODE${index}\u0000`;
  });
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const blocks = html.split(/\n{2,}/).map((block) => {
    const trimmed = block.trim();
    if (!trimmed) return "";
    if (/^\u0000CODE\d+\u0000$/.test(trimmed)) return trimmed;
    const listLines = trimmed.split("\n");
    if (listLines.every((line) => /^\s*[-*]\s+/.test(line))) {
      return `<ul>${listLines.map((line) => `<li>${line.replace(/^\s*[-*]\s+/, "")}</li>`).join("")}</ul>`;
    }
    if (listLines.every((line) => /^\s*\d+[.)]\s+/.test(line))) {
      return `<ol>${listLines.map((line) => `<li>${line.replace(/^\s*\d+[.)]\s+/, "")}</li>`).join("")}</ol>`;
    }
    return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
  });
  return blocks.join("").replace(/\u0000CODE(\d+)\u0000/g, (_, index) => codeBlocks[index]);
}

function makeMessageElement(message) {
  const isUser = message.role === "user";
  const article = document.createElement("article");
  article.className = `message${isUser ? " user" : ""}${message.error ? " message-error" : ""}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  if (isUser) {
    avatar.textContent = "Y";
  } else {
    avatar.innerHTML = '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="3.2" fill="currentColor"/><ellipse cx="16" cy="16" rx="12" ry="5.3" stroke="currentColor" stroke-width="1.7" transform="rotate(-35 16 16)"/><circle cx="25.2" cy="8.8" r="2" fill="currentColor"/></svg>';
  }

  const body = document.createElement("div");
  body.className = "message-body";
  if (!isUser) {
    const label = document.createElement("div");
    label.className = "message-label";
    label.textContent = "Orbit";
    body.append(label);
  }
  const text = document.createElement("div");
  text.className = "message-text";
  text.innerHTML = formatMessage(message.content);
  body.append(text);

  if (!isUser && !message.error) {
    const actions = document.createElement("div");
    actions.className = "message-actions";
    const copy = document.createElement("button");
    copy.className = "copy-button";
    copy.type = "button";
    copy.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="8" width="11" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M16 8V5a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h2" stroke="currentColor" stroke-width="1.6"/></svg><span>Copy</span>';
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        showToast("Copied to clipboard");
      } catch {
        showToast("Couldn't copy this response");
      }
    });
    actions.append(copy);
    body.append(actions);
  }

  article.append(avatar, body);
  return article;
}

function renderMessages(conversation) {
  elements.messages.replaceChildren();
  const hasMessages = Boolean(conversation && conversation.messages.length);
  elements.welcome.hidden = hasMessages;
  elements.messages.classList.toggle("visible", hasMessages);
  if (!hasMessages) return;
  for (const message of conversation.messages) {
    elements.messages.append(makeMessageElement(message));
  }
  elements.conversation.scrollTop = elements.conversation.scrollHeight;
}

function render() {
  renderHistory();
  renderMessages(getActiveConversation());
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 2100);
}

function setConnectionStatus(ready, text, model) {
  elements.connectionStatus.textContent = text;
  elements.statusDot.classList.toggle("ready", ready);
  elements.statusDot.classList.toggle("offline", text === "Server unavailable");
  if (model) elements.modelName.textContent = model;
}

async function checkStatus() {
  try {
    const response = await fetch("/api/status");
    if (!response.ok) throw new Error("Server unavailable");
    const status = await response.json();
    setConnectionStatus(status.ready, status.ready ? "Ready to chat" : "Add an API key to start", status.model || "Orbit AI");
  } catch {
    setConnectionStatus(false, "Server unavailable", "Orbit AI");
  }
}

function fitComposer() {
  elements.composer.style.height = "auto";
  elements.composer.style.height = `${Math.min(elements.composer.scrollHeight, 180)}px`;
  elements.sendButton.disabled = sending || elements.composer.value.trim().length === 0;
}

function setSending(isSending) {
  sending = isSending;
  elements.composer.disabled = isSending;
  elements.sendButton.disabled = isSending || elements.composer.value.trim().length === 0;
  elements.sendButton.innerHTML = isSending
    ? '<span class="send-spinner" aria-hidden="true"></span>'
    : '<svg viewBox="0 0 24 24" fill="none"><path d="m5 12 14-7-4.5 14-2.7-5.3L5 12Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="m11.8 13.7 3.5-4.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
}

function showTyping() {
  const article = document.createElement("article");
  article.className = "message";
  article.id = "typingIndicator";
  article.innerHTML = '<div class="message-avatar"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="3.2" fill="currentColor"/><ellipse cx="16" cy="16" rx="12" ry="5.3" stroke="currentColor" stroke-width="1.7" transform="rotate(-35 16 16)"/><circle cx="25.2" cy="8.8" r="2" fill="currentColor"/></svg></div><div class="message-body"><div class="message-label">Orbit</div><div class="typing-dots"><span></span><span></span><span></span></div></div>';
  elements.messages.append(article);
  elements.conversation.scrollTop = elements.conversation.scrollHeight;
}

async function sendMessage(content) {
  const text = content.trim();
  if (!text || sending) return;
  if (text.length > MAX_MESSAGE_LENGTH) {
    showToast(`Messages are limited to ${MAX_MESSAGE_LENGTH.toLocaleString()} characters`);
    return;
  }

  let conversation = getActiveConversation();
  if (!conversation) conversation = createConversation();
  conversation.messages.push({ role: "user", content: text });
  if (conversation.messages.filter((message) => message.role === "user").length === 1) {
    conversation.title = text.length > 35 ? `${text.slice(0, 35).trim()}…` : text;
  }
  conversation.updatedAt = Date.now();
  saveConversations();
  render();
  elements.composer.value = "";
  fitComposer();
  setSending(true);
  showTyping();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: conversation.messages.slice(-MAX_MESSAGES).map(({ role, content: message }) => ({
          role,
          content: message
        }))
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    if (typeof result.reply !== "string" || !result.reply.trim()) throw new Error("The AI returned an empty response.");
    conversation.messages.push({ role: "assistant", content: result.reply });
    if (result.model) {
      setConnectionStatus(true, "Ready to chat", result.model);
    }
  } catch (error) {
    conversation.messages.push({
      role: "assistant",
      content: error instanceof Error ? error.message : "Something went wrong. Please try again.",
      error: true
    });
  } finally {
    conversation.updatedAt = Date.now();
    saveConversations();
    render();
    setSending(false);
    elements.composer.focus();
  }
}

elements.chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(elements.composer.value);
});

elements.composer.addEventListener("input", fitComposer);
elements.composer.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!elements.sendButton.disabled) elements.chatForm.requestSubmit();
  }
});

elements.newChat.addEventListener("click", () => {
  activeId = null;
  localStorage.removeItem(ACTIVE_KEY);
  render();
  elements.composer.focus();
  closeSidebar();
});

elements.clearChat.addEventListener("click", () => {
  if (!getActiveConversation()) return;
  conversations = conversations.filter((item) => item.id !== activeId);
  activeId = null;
  localStorage.removeItem(ACTIVE_KEY);
  saveConversations();
  render();
  showToast("Conversation cleared");
});

elements.openSidebar.addEventListener("click", openSidebar);
elements.closeSidebar.addEventListener("click", closeSidebar);
elements.sidebarScrim.addEventListener("click", closeSidebar);
document.querySelectorAll(".suggestion-card").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt || ""));
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    activeId = null;
    localStorage.removeItem(ACTIVE_KEY);
    render();
    elements.composer.focus();
  }
  if (event.key === "Escape") closeSidebar();
});

if (!conversations.some((item) => item.id === activeId)) {
  activeId = null;
  localStorage.removeItem(ACTIVE_KEY);
}
render();
fitComposer();
checkStatus();

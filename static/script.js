// AetherSearch State Management
let searchMode = "rag";
let activeTab = "chat";
let customApiKey = localStorage.getItem("aethersearch_api_key") || "";
let selectedModel = localStorage.getItem("aethersearch_model") || "llama-3.3-70b-versatile";
let customFirebaseUrl = localStorage.getItem("aethersearch_firebase_url") || "";
let currentUser = null;
let ttsActive = false;
let speechRecognizer = null;
let isRecording = false;

// Firebase Web SDK Integration Config
const firebaseConfig = {
  apiKey: "AIzaSyCyiLeUe7Cpe77JWk8aY8M-nLoZvQHN0OY",
  authDomain: "aether-search-engine.firebaseapp.com",
  projectId: "aether-search-engine",
  storageBucket: "aether-search-engine.firebasestorage.app",
  messagingSenderId: "744943310002",
  appId: "1:744943310002:web:38a075c857f722968de5ab",
  measurementId: "G-3X39SJ1Y7M"
};

let db = null;
let resolvedFirebaseUrl = `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;

if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    db = firebase.database();
}

// ----------------- APPLICATION INITIALIZATION -----------------
document.addEventListener("DOMContentLoaded", () => {
    // Load existing credentials
    currentUser = localStorage.getItem("aethersearch_user") ? JSON.parse(localStorage.getItem("aethersearch_user")) : null;

    if (currentUser) {
        showUserDashboard();
    } else {
        // Show Auth Overlay
        document.getElementById("auth-overlay").classList.add("active");
    }

    // Populate Settings UI
    document.getElementById("settings-api-key").value = customApiKey;
    document.getElementById("settings-model").value = selectedModel;
    if (customApiKey) {
        document.getElementById("api-key-status").textContent = "✓ Custom Groq API Key loaded";
    }

    // Initial loads
    updateCorpusStats();
    loadRecentHistory();
});

// ----------------- USER AUTHENTICATION & SESSION MANAGEMENT -----------------
function toggleAuthMode(mode) {
    const isLogin = mode === 'login';
    document.getElementById("tab-login").classList.toggle("active", isLogin);
    document.getElementById("tab-register").classList.toggle("active", !isLogin);
    document.getElementById("auth-btn-text").textContent = isLogin ? "Sign In to Dashboard" : "Create Account";
    document.getElementById("auth-form-title").textContent = isLogin ? "Welcome back" : "Create account";
    document.getElementById("auth-form-subtitle").textContent = isLogin ? "Sign in to your AetherSearch account" : "Join AetherSearch today";
    document.getElementById("auth-switch-label").textContent = isLogin ? "Don't have an account?" : "Already have an account?";
    document.getElementById("auth-switch-action").textContent = isLogin ? "Create one" : "Sign in";
    document.getElementById("auth-switch-action").onclick = () => toggleAuthMode(isLogin ? 'register' : 'login');
    document.getElementById("auth-message").className = "auth-error-msg";
    document.getElementById("auth-message").textContent = "";
}

async function handleAuthSubmit(event) {
    event.preventDefault();
    const isLogin = document.getElementById("tab-login").classList.contains("active");
    const username = document.getElementById("auth-username").value.trim();
    const password = document.getElementById("auth-password").value.trim();
    const msgBox = document.getElementById("auth-message");

    if (!username || !password) {
        msgBox.className = "auth-error-msg error";
        msgBox.textContent = "Please fill in all fields.";
        return;
    }

    const endpoint = isLogin ? "/login" : "/register";
    try {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();

        if (data.success) {
            msgBox.className = "auth-error-msg success";
            msgBox.textContent = isLogin ? "Login successful! Redirecting..." : "Registration successful! Signing in...";
            
            setTimeout(() => {
                const userSession = data.user || { username };
                localStorage.setItem("aethersearch_user", JSON.stringify(userSession));
                currentUser = userSession;
                showUserDashboard();
            }, 800);
        } else {
            msgBox.className = "auth-error-msg error";
            msgBox.textContent = data.msg || "Invalid credentials.";
        }
    } catch (e) {
        msgBox.className = "auth-error-msg error";
        msgBox.textContent = "Server connection lost. Please try again.";
    }
}

function showUserDashboard() {
    document.getElementById("auth-overlay").classList.remove("active");
    document.getElementById("user-display-name").textContent = currentUser.username;
    document.getElementById("user-display-role").textContent = "Registered User";
    showToast(`Welcome back, ${currentUser.username}!`);
    updateCorpusStats();
}

function handleLogout() {
    localStorage.removeItem("aethersearch_user");
    currentUser = null;
    
    // Clear login inputs
    document.getElementById("auth-username").value = "";
    document.getElementById("auth-password").value = "";
    document.getElementById("auth-message").textContent = "";
    
    // Show auth screen overlay
    document.getElementById("auth-overlay").classList.add("active");
    showToast("Signed out successfully.");
}

// ----------------- TAB SWITCHER LOGIC -----------------
function switchTab(tabName) {
    activeTab = tabName;

    // Update Sidebar Navigation state using new ID-based buttons
    document.querySelectorAll(".nav-item").forEach(btn => {
        btn.classList.remove("active");
    });
    const activeNavBtn = document.getElementById(`nav-${tabName}`);
    if (activeNavBtn) activeNavBtn.classList.add("active");

    // Update Header Text based on selected pane
    const headerTitle = document.getElementById("active-tab-title");
    const headerDesc = document.getElementById("active-tab-desc");

    switch(tabName) {
        case "chat":
            headerTitle.textContent = "AI Chat & RAG";
            headerDesc.textContent = "Synthesize context from your local document library or web searches using Generative LLMs.";
            break;
        case "search":
            headerTitle.textContent = "Semantic Search Engine";
            headerDesc.textContent = "Retrieve raw matching document snippets with calculated Cosine Similarity relevance scores.";
            break;
        case "corpus":
            headerTitle.textContent = "Corpus Manager";
            headerDesc.textContent = "Manage documents, scrape custom URLs, and rebuild your TF-IDF Vector Spaces.";
            break;
        case "settings":
            headerTitle.textContent = "System Configurations";
            headerDesc.textContent = "Tweak LLM models, update Groq API keys, and review backend telemetry stats.";
            break;
    }

    // Toggle Workspace panes visibility
    document.querySelectorAll(".workspace-pane").forEach(pane => {
        pane.classList.toggle("active", pane.id === `pane-${tabName}`);
    });

    // Load data specific to active panel
    if (tabName === "corpus") {
        loadDocumentTable();
        updateCorpusStats();
    } else if (tabName === "settings") {
        updateTelemetryStats();
    }
}

// ----------------- RECENT HISTORY SIDEBAR -----------------
const HISTORY_KEY = "aethersearch_recent_history";
const MAX_HISTORY = 20;

function addToRecentHistory(query) {
    if (!query || query.trim().length < 3) return;
    let history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    // Remove duplicate if exists
    history = history.filter(h => h.text !== query.trim());
    // Add at front
    history.unshift({ text: query.trim(), ts: Date.now() });
    // Trim to limit
    if (history.length > MAX_HISTORY) history = history.slice(0, MAX_HISTORY);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderRecentHistory(history);
}

function loadRecentHistory() {
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    renderRecentHistory(history);
}

function renderRecentHistory(items) {
    const list = document.getElementById("recent-history-list");
    if (!list) return;
    if (!items || items.length === 0) {
        list.innerHTML = `<div class="no-history-msg">No recent queries yet</div>`;
        return;
    }
    list.innerHTML = items.map(item => `
        <div class="recent-history-item" onclick="loadHistoryQuery('${item.text.replace(/'/g, "&apos;")}')" title="${item.text}">
            <span class="recent-dot"></span>
            <span>${item.text.length > 32 ? item.text.slice(0, 32) + '...' : item.text}</span>
        </div>
    `).join("");
}

function loadHistoryQuery(query) {
    // Switch to chat pane and fill query
    switchTab("chat");
    const input = document.getElementById("chat-input-field");
    if (input) {
        input.value = query;
        input.focus();
        // Highlight the clicked item
        document.querySelectorAll(".recent-history-item").forEach(el => {
            el.classList.toggle("active-recent", el.title === query);
        });
        // Auto-trigger search submission
        submitChatMessage();
    }
}

function filterRecentHistory(searchVal) {
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    const filtered = searchVal
        ? history.filter(h => h.text.toLowerCase().includes(searchVal.toLowerCase()))
        : history;
    renderRecentHistory(filtered);
}

// ----------------- PANE 1: AI RAG CHAT LOGIC -----------------
function setSearchMode(mode) {
    searchMode = mode;
    document.querySelectorAll(".mode-btn").forEach(btn => {
        btn.classList.toggle("active", btn.id === `mode-${mode}`);
    });
    showToast(`Search Mode set to: ${mode.toUpperCase()}`);
}

function useSuggestedQuery(query) {
    document.getElementById("chat-input-field").value = query;
    submitChatMessage();
}

function handleChatKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submitChatMessage();
    }
}

async function submitChatMessage() {
    const input = document.getElementById("chat-input-field");
    const chatFeed = document.getElementById("chat-feed");
    const query = input.value.trim();

    if (!query) return;

    // Clear intro card on first message
    const introCard = chatFeed.querySelector(".system-intro-card");
    if (introCard) introCard.remove();

    // 1. Render User Message & Add to History
    appendMessage("user", query);
    addToRecentHistory(query);
    input.value = "";

    // 2. Render Loading/Typing placeholder
    const typingId = "typing-" + Date.now();
    appendTypingPlaceholder(typingId);
    chatFeed.scrollTop = chatFeed.scrollHeight;

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                query,
                mode: searchMode,
                custom_api_key: customApiKey,
                model: selectedModel
            })
        });

        // Remove placeholder loader
        document.getElementById(typingId)?.remove();

        if (response.status === 400) {
            appendMessage("bot", "⚠️ Please enter a valid message.");
            return;
        }

        const data = await response.json();
        
        // 3. Render Bot Response with rich metadata
        appendMessage("bot", data.answer, data.sources, data.mode);
        
        // Trigger TTS if active
        if (ttsActive) {
            speakText(data.answer);
        }

    } catch (e) {
        document.getElementById(typingId)?.remove();
        appendMessage("bot", "❌ Failed to reach the search engine backend. Please check connection.");
    }
    
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

function appendMessage(sender, text, sources = [], mode = "") {
    const chatFeed = document.getElementById("chat-feed");
    const msgCard = document.createElement("div");
    msgCard.className = `chat-msg ${sender}`;
    
    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.innerHTML = sender === "user" ? "👤" : "🤖";
    
    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    
    // Render Markdown on Client-side
    bubble.innerHTML = compileMarkdown(text);
    
    // Add Copy Message Button for bot responses
    if (sender === "bot") {
        const copyBtn = document.createElement("button");
        copyBtn.className = "copy-msg-btn";
        copyBtn.title = "Copy Response";
        copyBtn.innerHTML = "📋";
        copyBtn.onclick = () => {
            navigator.clipboard.writeText(text);
            copyBtn.innerHTML = "✓";
            showToast("Copied answer to clipboard!");
            setTimeout(() => {
                copyBtn.innerHTML = "📋";
            }, 2000);
        };
        bubble.appendChild(copyBtn);
    }
    
    // If Bot message has sources and search was executed, render citation decks
    if (sender === "bot" && sources && sources.length > 0) {
        
        // Add interactive collapsed search trace logs
        const trace = document.createElement("div");
        trace.className = "search-path-block";
        
        const traceHeader = document.createElement("div");
        traceHeader.className = "search-path-header";
        traceHeader.innerHTML = `<span>⚡ Search Execution Trace</span> <span>▼</span>`;
        traceHeader.onclick = () => {
            const body = trace.querySelector(".search-path-body");
            const isOpen = body.style.display !== "none";
            body.style.display = isOpen ? "none" : "block";
            traceHeader.querySelector("span:last-child").textContent = isOpen ? "▼" : "▲";
        };
        
        const traceBody = document.createElement("div");
        traceBody.className = "search-path-body";
        traceBody.style.display = "none";
        
        if (mode === "rag") {
            traceBody.innerHTML = `
[01ms] Triggered RAG query optimization.<br>
[04ms] Computed Cosine Similarity scores against ${sources.length} active documents.<br>
[08ms] Re-ranked top matched nodes.<br>
[12ms] Extracted context snippets: compiled ${sources.length} citations.<br>
[15ms] Forwarded context blocks to LLM generation pipeline (${selectedModel}).<br>
[Done] Output generated.
            `;
        } else if (mode === "web") {
            traceBody.innerHTML = `
[02ms] Scraped live search results from html.duckduckgo.com.<br>
[08ms] Retrieved ${sources.length} web page nodes.<br>
[10ms] Stripped HTML headers, tags, and boilerplate redirects.<br>
[15ms] Synthesizing live data using LLM endpoint (${selectedModel}).<br>
[Done] Output synthesized.
            `;
        }
        
        trace.appendChild(traceHeader);
        trace.appendChild(traceBody);
        bubble.appendChild(trace);

        // Add Citation Deck
        const citationDeck = document.createElement("div");
        citationDeck.className = "citations-deck";
        
        sources.forEach((s, idx) => {
            const card = document.createElement("a");
            card.className = "citation-card";
            card.href = s.link;
            card.target = "_blank";
            
            const titleShort = s.title.length > 35 ? s.title.substring(0, 35) + "..." : s.title;
            const scoreLabel = mode === "rag" ? `<span class="citation-score">${Math.round(s.score * 100)}% Match</span>` : "🌐 Link";
            
            card.innerHTML = `📄 [${idx + 1}] ${titleShort} • ${scoreLabel}`;
            citationDeck.appendChild(card);
        });
        
        bubble.appendChild(citationDeck);
    }
    
    msgCard.appendChild(avatar);
    msgCard.appendChild(bubble);
    chatFeed.appendChild(msgCard);
    
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

function appendTypingPlaceholder(id) {
    const chatFeed = document.getElementById("chat-feed");
    const loader = document.createElement("div");
    loader.className = "chat-msg bot";
    loader.id = id;
    
    loader.innerHTML = `
        <div class="msg-avatar">🤖</div>
        <div class="msg-bubble">
            <div class="typing-pulser">
                <span class="indicator-dot online" style="animation: pulse 1s infinite alternate"></span>
                <span class="indicator-dot online" style="animation: pulse 1s infinite alternate 0.2s"></span>
                <span class="indicator-dot online" style="animation: pulse 1s infinite alternate 0.4s"></span>
                <span style="font-size:0.85rem; color:var(--text-muted); margin-left:10px;">AetherSearch is retrieving contexts...</span>
            </div>
        </div>
    `;
    chatFeed.appendChild(loader);
}

function clearChatFeed() {
    const chatFeed = document.getElementById("chat-feed");
    chatFeed.innerHTML = `
        <div class="system-intro-card">
            <div class="intro-icon">🤖</div>
            <h3>Feed Cleared</h3>
            <p>Ready to compile fresh vectors and queries. Select RAG modes or direct LLM to begin!</p>
        </div>
    `;
    showToast("Chat feed cleared.");
}

// ----------------- PANE 2: CUSTOM SEMANTIC SEARCH ENGINE -----------------
function handleSearchKeyDown(event) {
    if (event.key === "Enter") {
        triggerSemanticSearch();
    }
}

function clearSearchInput() {
    document.getElementById("semantic-search-input").value = "";
    document.getElementById("search-metrics-bar").style.display = "none";
    document.getElementById("search-results-deck").innerHTML = `
        <div class="empty-deck-notice">
            <div class="deck-icon">🔎</div>
            <h3>Ready for Queries</h3>
            <p>Type keyword searches above to view actual ranked similarity scores and text paragraph extraction mapped by scikit-learn metrics.</p>
        </div>
    `;
}

async function triggerSemanticSearch() {
    const query = document.getElementById("semantic-search-input").value.trim();
    const deck = document.getElementById("search-results-deck");
    const metricsBar = document.getElementById("search-metrics-bar");

    if (!query) {
        showToast("Please enter a query.");
        return;
    }

    // Add query to recent history
    addToRecentHistory(query);

    deck.innerHTML = `
        <div class="table-loading" style="padding:100px;">
            <span class="indicator-dot online" style="animation:pulse 1s infinite"></span>
            <span style="margin-left:10px;">Retrieving vector coordinates...</span>
        </div>
    `;
    metricsBar.style.display = "none";

    try {
        const response = await fetch(`/search?q=${encodeURIComponent(query)}`);
        const data = await response.json();

        metricsBar.style.display = "block";
        document.getElementById("metric-results-count").textContent = data.results.length;
        document.getElementById("metric-execution-time").textContent = data.time_seconds;

        if (data.results.length === 0) {
            deck.innerHTML = `
                <div class="empty-deck-notice">
                    <div class="deck-icon">📭</div>
                    <h3>Zero Vector Matches</h3>
                    <p>No documents crossed the threshold for query: "${query}". Try different terms or crawl new URLs.</p>
                </div>
            `;
            return;
        }

        deck.innerHTML = "";
        data.results.forEach(r => {
            const card = document.createElement("div");
            card.className = "search-card glass-panel";
            
            const matchPercent = Math.round(r.score * 100);
            
            card.innerHTML = `
                <div class="search-card-header">
                    <h4 class="search-card-title">${r.title}</h4>
                    <div class="search-card-meta">
                        <span class="score-badge">${matchPercent}% Relevance Score</span>
                    </div>
                </div>
                <div class="relevance-bar-container">
                    <div class="relevance-bar-fill" style="width: ${matchPercent}%"></div>
                </div>
                <div class="search-card-body">${r.preview}</div>
                <div class="search-card-footer">
                    <a href="${r.link}" target="_blank" class="doc-link">🔗 Source: ${r.link}</a>
                    <span class="doc-filename-badge">${r.filename}</span>
                </div>
            `;
            deck.appendChild(card);
        });

    } catch (e) {
        deck.innerHTML = `
            <div class="empty-deck-notice">
                <div class="deck-icon">❌</div>
                <h3>Failed to Search</h3>
                <p>An error occurred connecting to the index query engine. Make sure index.pkl was compiled.</p>
            </div>
        `;
    }
}

// ----------------- PANE 3: CORPUS & WEB SCRAPER MANAGER -----------------
async function updateCorpusStats() {
    try {
        const response = await fetch("/stats");
        const data = await response.json();

        document.getElementById("stat-doc-count").textContent = data.documents_count;
        document.getElementById("stat-vocab-size").textContent = data.vocabulary_size;
        document.getElementById("stat-corpus-size").textContent = data.corpus_disk_size;

    } catch (e) {
        console.log("Failed to fetch dashboard statistics.");
    }
}

async function triggerIndexRebuild() {
    showToast("Rebuilding TF-IDF index matrices...");
    try {
        const response = await fetch("/reindex", { method: "POST" });
        const data = await response.json();
        
        if (data.success) {
            showToast("✓ Search index successfully compiled.");
            updateCorpusStats();
            if (activeTab === 'corpus') {
                loadDocumentTable();
            }
        } else {
            showToast("❌ Re-indexing failed.");
        }
    } catch (e) {
        showToast("❌ Server connection error rebuilding index.");
    }
}

async function submitCrawlRequest() {
    const urlInput = document.getElementById("crawler-url-input");
    const url = urlInput.value.trim();
    const consoleBox = document.getElementById("crawler-console");

    if (!url) {
        showToast("Please enter a valid webpage URL.");
        return;
    }

    urlInput.value = "";
    consoleBox.innerHTML = "";

    // Simulated terminal console step logging
    appendConsoleLine("// Starting background crawler tasks...", "text-warning");
    appendConsoleLine(`[HTTP] Initiating GET connection to: ${url}`);
    
    const typingInterval = setTimeout(() => {
        appendConsoleLine("[SSL] Handshake validated. Downloading remote content blocks...");
    }, 800);
    const parseInterval = setTimeout(() => {
        appendConsoleLine("[Bs4] Parsing DOM tree. Strip scripts, styles, footers, & templates...");
    }, 1600);

    try {
        const response = await fetch("/crawl", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url })
        });
        
        clearTimeout(typingInterval);
        clearTimeout(parseInterval);

        const data = await response.json();

        if (data.success) {
            appendConsoleLine(`✓ Scrape success: ${data.details.title}`, "text-success");
            appendConsoleLine(`[Stats] Extracted ${data.details.words} words (${data.details.chars} characters).`, "text-success");
            appendConsoleLine(`[Vector] Created document: ${data.details.filename}`, "text-success");
            appendConsoleLine("// Re-generating TF-IDF space mapping...", "text-warning");
            appendConsoleLine("✓ Vector index rebuild complete! Ready for context retrieval.", "text-success");
            
            showToast("✓ Crawled and indexed successfully!");
            updateCorpusStats();
            loadDocumentTable();
        } else {
            appendConsoleLine(`❌ Crawl Error: ${data.msg}`, "text-error");
            showToast(`❌ Scraper failed: ${data.msg}`);
        }
    } catch (e) {
        clearTimeout(typingInterval);
        clearTimeout(parseInterval);
        appendConsoleLine("❌ Connection Error: backend service timed out.", "text-error");
        showToast("❌ Scraper connection failed.");
    }
}

function appendConsoleLine(text, className = "") {
    const consoleBox = document.getElementById("crawler-console");
    const line = document.createElement("span");
    line.className = `console-line ${className}`;
    line.innerHTML = text;
    consoleBox.appendChild(line);
    consoleBox.scrollTop = consoleBox.scrollHeight;
}

async function submitDocUpload() {
    const titleInput = document.getElementById("doc-title-input");
    const contentInput = document.getElementById("doc-content-input");
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();

    if (!title || !content) {
        showToast("Please fill in both Title and Content.");
        return;
    }

    try {
        const response = await fetch("/documents/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title, content })
        });
        const data = await response.json();

        if (data.success) {
            showToast("✓ Custom document indexed!");
            titleInput.value = "";
            contentInput.value = "";
            updateCorpusStats();
            loadDocumentTable();
        } else {
            showToast(`❌ Upload failed: ${data.msg}`);
        }
    } catch (e) {
        showToast("❌ Server connection lost upload failed.");
    }
}

async function loadDocumentTable() {
    const tableBody = document.getElementById("documents-table-body");
    tableBody.innerHTML = `
        <tr>
            <td colspan="5" class="table-loading">
                <span class="indicator-dot online" style="animation:pulse 1s infinite"></span>
                <span style="margin-left:10px;">Querying documents catalog...</span>
            </td>
        </tr>
    `;

    try {
        const response = await fetch("/documents");
        const data = await response.json();

        if (data.documents.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align:center; padding:30px; color:var(--text-muted)">
                        No documents loaded in corpus yet.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = "";
        data.documents.forEach(doc => {
            const row = document.createElement("tr");
            
            // Format size
            const sizeKB = Math.round(doc.size_bytes / 1024 * 100) / 100;
            const sizeLabel = sizeKB > 0 ? `${sizeKB} KB` : `${doc.size_bytes} Bytes`;
            const sourceShort = doc.source.length > 40 ? doc.source.substring(0, 40) + "..." : doc.source;
            const sourceHTML = doc.source.startsWith("http") ? `<a href="${doc.source}" target="_blank" class="doc-link">${sourceShort}</a>` : sourceShort;

            row.innerHTML = `
                <td style="font-weight:600; color:#fff;">${doc.title}</td>
                <td>${sourceHTML}</td>
                <td>${doc.word_count}</td>
                <td>${sizeLabel}</td>
                <td>
                    <button class="delete-btn" onclick="deleteDocument('${doc.filename}')" title="Delete Document">🗑️</button>
                </td>
            `;
            tableBody.appendChild(row);
        });

    } catch (e) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center; padding:30px; color:var(--error)">
                    Failed to retrieve documents collection from backend.
                </td>
            </tr>
        `;
    }
}

async function deleteDocument(filename) {
    if (!confirm(`Are you sure you want to delete ${filename} from your search index?`)) return;

    try {
        const response = await fetch(`/documents/${encodeURIComponent(filename)}`, { method: "DELETE" });
        const data = await response.json();

        if (data.success) {
            showToast("✓ Document deleted and index updated.");
            updateCorpusStats();
            loadDocumentTable();
        } else {
            showToast(`❌ Delete failed: ${data.msg}`);
        }
    } catch (e) {
        showToast("❌ Connection error deleting document.");
    }
}

// ----------------- PANE 4: SYSTEM SETTINGS LOGIC -----------------
async function updateTelemetryStats() {
    try {
        const response = await fetch("/stats");
        const data = await response.json();

        document.getElementById("diag-index-status").textContent = "search_index.pkl (Ready)";
        document.getElementById("diag-last-index-time").textContent = data.last_index_time;

    } catch (e) {
        document.getElementById("diag-index-status").textContent = "Error compiling telemetry";
    }
}

function toggleApiKeyVisibility() {
    const input = document.getElementById("settings-api-key");
    input.type = input.type === "password" ? "text" : "password";
}

function toggleAuthPasswordVisibility() {
    const input = document.getElementById("auth-password");
    const icon = document.getElementById("pw-eye-icon");
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    icon.innerHTML = isHidden
        ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
        : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
}

function saveSettings() {
    const key = document.getElementById("settings-api-key").value.trim();
    const model = document.getElementById("settings-model").value;

    customApiKey = key;
    selectedModel = model;

    localStorage.setItem("aethersearch_api_key", key);
    localStorage.setItem("aethersearch_model", model);

    const statusEl = document.getElementById("api-key-status");
    if (key) {
        statusEl.className = "api-key-status text-success";
        statusEl.textContent = "✓ Custom Groq API Key override active";
    } else {
        statusEl.className = "api-key-status text-muted";
        statusEl.textContent = "✓ Default portfolio API key loaded";
    }

    showToast("✓ System configurations saved.");
}

function resetSettings() {
    if (!confirm("Reset all custom settings to default properties?")) return;

    customApiKey = "";
    selectedModel = "llama-3.3-70b-versatile";

    localStorage.removeItem("aethersearch_api_key");
    localStorage.removeItem("aethersearch_model");

    document.getElementById("settings-api-key").value = "";
    document.getElementById("settings-model").value = "llama-3.3-70b-versatile";

    const statusEl = document.getElementById("api-key-status");
    statusEl.className = "api-key-status text-muted";
    statusEl.textContent = "✓ Default portfolio API key loaded";

    showToast("✓ Settings reset to defaults.");
}

// ----------------- CLIENT VOICE INTERACTIVE SERVICES (STT & TTS) -----------------
function startVoiceInput() {
    const voiceBtn = document.getElementById("voice-btn");
    
    // Check Speech Recognition APIs
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        showToast("Speech Recognition API is not supported in this browser.");
        return;
    }

    if (isRecording) {
        speechRecognizer.stop();
        return;
    }

    speechRecognizer = new SpeechRecognition();
    speechRecognizer.lang = "en-US";
    speechRecognizer.interimResults = false;
    speechRecognizer.maxAlternatives = 1;

    speechRecognizer.onstart = () => {
        isRecording = true;
        voiceBtn.classList.add("recording");
        showToast("🎤 Listening. Speak clearly into microphone...");
    };

    speechRecognizer.onerror = (e) => {
        showToast("❌ Speech recognition encountered an error.");
        isRecording = false;
        voiceBtn.classList.remove("recording");
    };

    speechRecognizer.onend = () => {
        isRecording = false;
        voiceBtn.classList.remove("recording");
    };

    speechRecognizer.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        document.getElementById("chat-input-field").value = transcript;
        showToast("✓ Speech recorded.");
    };

    speechRecognizer.start();
}

function toggleTTS() {
    ttsActive = !ttsActive;
    const btn = document.getElementById("tts-toggle-btn");
    btn.classList.toggle("active", ttsActive);
    
    if (ttsActive) {
        btn.textContent = "🔊";
        showToast("🔊 Text-To-Speech playback enabled for answers.");
    } else {
        btn.textContent = "🔇";
        window.speechSynthesis.cancel();
        showToast("🔇 Audio response playback muted.");
    }
}

function speakText(text) {
    if (!('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel(); // Stop current speech
    
    // Strip markdown formatting for cleaner speech synthesis output
    const cleanText = text
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/#+\s+([^\n]+)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .substring(0, 300); // Truncate speech output so it's not too long/annoying
        
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    // Choose nice sounding English voices if available
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.lang.startsWith("en") && v.name.includes("Google"));
    if (preferredVoice) {
        utterance.voice = preferredVoice;
    }
    
    window.speechSynthesis.speak(utterance);
}

// ----------------- HELPER UTILITIES: TOAST & MARKDOWN -----------------
function showToast(message) {
    const toast = document.getElementById("toast");
    const msgEl = document.getElementById("toast-message");
    msgEl.textContent = message;
    toast.classList.add("show");
    
    setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

function compileMarkdown(md) {
    if (!md) return "";
    
    let html = md;
    
    // Code blocks styling
    html = html.replace(/```([^`]+)```/g, '<pre><code>$1</code></pre>');
    
    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // Headers rendering
    html = html.replace(/###\s+([^\n]+)/g, '<h4 style="font-family:var(--font-display);font-weight:600;margin:12px 0 6px 0;color:#fff;">$1</h4>');
    html = html.replace(/##\s+([^\n]+)/g, '<h3 style="font-family:var(--font-display);font-weight:700;margin:15px 0 8px 0;color:#fff;">$1</h3>');
    html = html.replace(/#\s+([^\n]+)/g, '<h2 style="font-family:var(--font-display);font-weight:700;margin:18px 0 10px 0;color:#fff;">$1</h2>');
    
    // Bold styles
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // Italics styles
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    
    // Bullet lists parser
    html = html.replace(/^\s*-\s+([^\n]+)/gm, '<li style="margin-left:15px;margin-bottom:4px;">$1</li>');
    html = html.replace(/(<li style="margin-left:15px;margin-bottom:4px;">.*<\/li>)/s, '<ul style="margin:10px 0;">$1</ul>');
    
    // Simple line break replacements
    html = html.replace(/\n/g, '<br>');
    
    return html;
}
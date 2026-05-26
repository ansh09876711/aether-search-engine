# AetherSearch - Next-Gen AI RAG & Semantic Search Portal

AetherSearch is a premium, high-fidelity **Retrieval-Augmented Generation (RAG) & Semantic Search Engine** SPA designed as a production-grade showcase portfolio project. It integrates a custom scraping bot, standard text-tokenization vectorizers, real-time cosine similarity search re-rankers, and generative cloud LLM synthesis with highly resilient fail-safe architectures.

The entire interface is built with a state-of-the-art **deep-space glassmorphism dark theme** featuring smooth CSS micro-animations, real-time web crawlers with visual terminal log monitoring, Speech-to-Text inputs, and audio voice synthesis.

---

## 🪐 Key Features

1. **Dual Search Modes**:
   * **Local RAG (Retrieval-Augmented Generation)**: Answers user prompts by querying local indexes, locating highly relevant snippets, and feeding them as target reference contexts to generative APIs.
   * **Live Web Search**: Queries DuckDuckGo dynamically, strips boilerplate HTML layouts, summarizes top references, and cites direct URLs.
2. **Custom Web Scraper**: On-demand BeautifulSoup crawler that strips out scripts, style elements, nav links, and footers, saving clean content blocks to the vector space.
3. **Dynamic TF-IDF Vector Space**: Built using `scikit-learn`'s TF-IDF vector fitting. Rebuilds instantly when new URLs are scraped or custom text blocks are uploaded.
4. **Interactive Chat Sidebar (ChatGPT-Style)**: Live session tracking, search filtering, user profile layouts, and clicking history items auto-triggers a new search.
5. **Robust Fail-Safe Engine**: Automatic **Local Context Extraction Fallback** that parses and highlights key sentences using heuristic rules if Groq API keys are rate-limited or offline.
6. **Voice Integrations**: Interactive microphone Speech-to-Text voice typing coupled with optional Text-to-Speech audio response synthesis.

---

## 🛠️ Project Architecture

AetherSearch uses a modular multi-tier architecture to process data securely and quickly:

```mermaid
graph TD
    User([User/Recruiter]) -->|Interacts| UI[Glassmorphism Frontend SPA]
    UI -->|API Requests| Backend[Flask API Server]
    
    subgraph Data Layer
        Backend -->|Query/Auth| SQL[(SQLite users.db)]
        Backend -->|Fetch/Delete| Disk[(data/ Text Corpus)]
    end
    
    subgraph Engine Layer
        Backend -->|Crawl URLs| Scraper[BeautifulSoup Web Scraper]
        Scraper -->|Save plain text| Disk
        
        Backend -->|Fit Vector Space| Indexer[TfidfVectorizer Indexer]
        Disk -->|Scan files| Indexer
        Indexer -->|Save index| Pickle[search_index.pkl]
        
        Backend -->|Query ranked docs| Search[Cosine Similarity Search Engine]
        Pickle -->|Load models| Search
        Disk -->|Read files| Search
    end
    
    subgraph Synthesis Layer
        Backend -->|Generate RAG context| LLM[Groq Cloud LLM API]
        LLM -->|Fallback context highlights| RuleEngine[Local Fallback Extractor]
    end
```

---

## 📂 File Structure

*   `app.py`: Flask central application server and REST endpoints.
*   `auth.py`: Salted SHA-256 SQLite credential validators and registrations.
*   `crawler.py`: Modular BeautifulSoup parser with custom browser headers.
*   `indexer.py`: TF-IDF vector fitting and local pickling pipelines.
*   `search_engine.py`: Dynamic index analyzer and Cosine Similarity calculators.
*   `search_api.py`: live DuckDuckGo scraper and snippet processor.
*   `summarizer.py`: Context synthesizer with Groq LLM and heuristic backups.
*   `templates/`: HTML markup templates (`landing.html` and `index.html`).
*   `static/`: Sleek space CSS stylesheets and state-managing JS controllers.

---

## 🚀 Quick Start Guide

### Prerequisites
*   Python 3.8 or higher installed on your computer.
*   An active internet connection (to fetch packages and perform web searches).

### 1. Clone & Set Up Directory
Open your terminal inside the project directory:

```bash
# Verify Python is installed
python --version
```

### 2. Install Dependencies
Run the package installer to load necessary vectors, math modules, and web parsers:

```bash
pip install -r requirements.txt
```
*(Dependencies: `flask`, `requests`, `beautifulsoup4`, `scikit-learn`)*

### 3. Launch Flask Server
Start the local web application:

```bash
python app.py
```
*Note: The server will automatically create `data/` directories, initialize `users.db` tables, and compile the `search_index.pkl` binary archive instantly.*

### 4. Open in Browser
Open your browser and navigate to:
**[http://127.0.0.1:5000](http://127.0.0.1:5000)**

---

## 💎 Placement Showcase Guide (Recruiter Demo Scripts)

Showcase your engineering capabilities to hiring managers using these interactive flows:

1.  **Bypass Login (Great UX Showcase)**:
    *   Click **"Continue as Guest (Recruiter Preview)"** to instantly unlock the full dashboard without registering a new profile.
2.  **Live Web Scraper Demonstration**:
    *   Navigate to **Corpus Manager**.
    *   Input a rich informational URL (e.g. `https://en.wikipedia.org/wiki/Vector_space_model`).
    *   Click **Scrape & Index** and watch the terminal logs output each crawler stage in real-time.
    *   Witness the vocab index and word count stats update instantly.
3.  **Local RAG vs. General Synthesis**:
    *   Go to **AI Chat & RAG** and select **Local RAG** mode.
    *   Query: *"Explain the mathematical foundation of vector models."*
    *   Observe the clickable citation tags showing EXACT Cosine Similarity matches and re-ranking traces.
4.  **Resiliency Toggle (Groq Settings)**:
    *   Go to the **System Settings** tab.
    *   Explain that if the pre-configured Groq API keys are rate-limited, they can easily paste their custom Groq Key in 2 seconds to resume high-speed synthesis!

---

Developed with ❤️ as a placements portfolio piece. For feedback, questions, or integrations, feel free to submit an issue or contact the maintainers.

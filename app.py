import os
import time
import re
from flask import Flask, render_template, request, jsonify

# Load .env file for local development
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass  # dotenv not installed, use system env vars directly

# Import custom services
from auth import init_db, register, login
from crawler import crawl_url
from indexer import build_index
from search_engine import search as local_search
from search_api import web_search
from summarizer import summarize

app = Flask(__name__)

# Ensure Database and Index are initialized on startup
init_db()
build_index()

@app.route("/")
def landing():
    return render_template("landing.html")

@app.route("/portal")
def home():
    return render_template("index.html")

@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json() or {}
    query = data.get("query", "").strip()
    mode = data.get("mode", "rag")  # 'rag', 'web', 'none'
    custom_api_key = data.get("custom_api_key", "").strip()
    model = data.get("model", "llama-3.3-70b-versatile")
    
    if not query:
        return jsonify({"answer": "Please enter a valid query."}), 400
        
    results = []
    sources = []
    answer = ""
    
    # 1. RAG Search Mode (Local Corpus Search)
    if mode == "rag":
        results = local_search(query)
        context_parts = []
        for r in results:
            sources.append({
                "title": r["title"],
                "link": r["link"],
                "filename": r["filename"],
                "score": r["score"]
            })
            context_parts.append(f"Source Document: {r['title']}\nFilename: {r['filename']}\nContent Preview: {r['preview']}")
        
        if context_parts:
            combined = "\n\n---\n\n".join(context_parts)
            answer = summarize(combined, query=query, custom_api_key=custom_api_key, model=model)
        else:
            answer = (
                "🔍 **No relevant local sources found in your document corpus.**\n\n"
                "I couldn't locate any matching information in the indexed database to answer your question. "
                "You can add sources by pasting articles or running the **Web Scraper** in the Corpus Manager tab!"
            )
            
    # 2. Live Web Search Mode
    elif mode == "web":
        results = web_search(query)
        context_parts = []
        for r in results:
            sources.append({
                "title": r["title"],
                "link": r["link"],
                "filename": "Live Web Page",
                "score": 1.0  # Web search hits
            })
            context_parts.append(f"Web Page Title: {r['title']}\nURL: {r['link']}\nSnippet: {r['snippet']}")
            
        combined = "\n\n---\n\n".join(context_parts)
        answer = summarize(combined, query=query, custom_api_key=custom_api_key, model=model)
        
    # 3. Direct LLM Mode (No Search context)
    else:
        answer = summarize(query, query=None, custom_api_key=custom_api_key, model=model)
        
    return jsonify({
        "answer": answer,
        "sources": sources,
        "mode": mode
    })

@app.route("/search", methods=["GET"])
def raw_search():
    query = request.args.get("q", "").strip()
    if not query:
        return jsonify({"results": [], "time_seconds": 0.0})
        
    start_time = time.time()
    results = local_search(query)
    elapsed = time.time() - start_time
    
    return jsonify({
        "query": query,
        "results": results,
        "time_seconds": round(elapsed, 4)
    })

# ----------------- AUTH ENDPOINTS -----------------

@app.route("/register", methods=["POST"])
def register_user():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()
    
    success, msg = register(username, password)
    return jsonify({
        "success": success,
        "msg": msg
    })

@app.route("/login", methods=["POST"])
def login_user():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()
    
    user = login(username, password)
    return jsonify({
        "success": bool(user),
        "user": user
    })

# ----------------- CORPUS ENDPOINTS -----------------

@app.route("/documents", methods=["GET"])
def list_documents():
    data_dir = "data"
    if not os.path.exists(data_dir):
        os.makedirs(data_dir)
        
    documents = []
    files = [f for f in os.listdir(data_dir) if f.endswith(".txt")]
    
    for file in files:
        filepath = os.path.join(data_dir, file)
        try:
            size = os.path.getsize(filepath)
            with open(filepath, "r", encoding="utf-8") as f:
                content = f.read()
                
            # Extract meta headers
            title = file
            source = "Local Upload"
            for line in content.splitlines()[:5]:
                if line.startswith("Title: "):
                    title = line.replace("Title: ", "").strip()
                elif line.startswith("Source URL: "):
                    source = line.replace("Source URL: ", "").strip()
                    
            documents.append({
                "filename": file,
                "title": title,
                "source": source,
                "size_bytes": size,
                "word_count": len(content.split()),
                "char_count": len(content)
            })
        except Exception:
            continue
            
    return jsonify({"documents": documents})

@app.route("/documents/upload", methods=["POST"])
def upload_document():
    data = request.get_json() or {}
    title = data.get("title", "").strip()
    content = data.get("content", "").strip()
    
    if not title or not content:
        return jsonify({"success": False, "msg": "Title and content are required."}), 400
        
    # Generate clean safe filename
    safe_title = re.sub(r'[^a-zA-Z0-9_\-]', '', title.replace(" ", "_")).lower()
    filename = f"upload_{safe_title}.txt"
    filepath = os.path.join("data", filename)
    
    try:
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(f"Source URL: Manual Upload\n")
            f.write(f"Title: {title}\n\n")
            f.write(content)
            
        # Re-build TF-IDF vector space
        success, count = build_index()
        return jsonify({
            "success": True,
            "msg": f"Document upload successful! Index updated ({count} items)."
        })
    except Exception as e:
        return jsonify({"success": False, "msg": f"Error saving document: {str(e)}"}), 500

@app.route("/documents/<filename>", methods=["DELETE"])
def delete_document(filename):
    # Security check: prevent directory traversal
    if ".." in filename or "/" in filename or "\\" in filename:
        return jsonify({"success": False, "msg": "Invalid filename."}), 400
        
    filepath = os.path.join("data", filename)
    if os.path.exists(filepath):
        try:
            os.remove(filepath)
            # Reindex corpus
            build_index()
            return jsonify({"success": True, "msg": f"Document '{filename}' successfully removed and index rebuilt."})
        except Exception as e:
            return jsonify({"success": False, "msg": f"Error removing file: {str(e)}"}), 500
    else:
        return jsonify({"success": False, "msg": "Document not found."}), 404

@app.route("/crawl", methods=["POST"])
def run_crawler():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    
    if not url:
        return jsonify({"success": False, "msg": "URL parameter is required."}), 400
        
    success, res = crawl_url(url, "data")
    if success:
        # Re-build TF-IDF index instantly
        build_index()
        return jsonify({
            "success": True,
            "msg": f"Successfully crawled and indexed '{res['title']}'!",
            "details": res
        })
    else:
        return jsonify({
            "success": False,
            "msg": res
        })

@app.route("/reindex", methods=["POST"])
def manual_reindex():
    success, count = build_index()
    if success:
        return jsonify({"success": True, "msg": f"Index rebuild complete. Processed {count} documents."})
    return jsonify({"success": False, "msg": "Error performing index rebuild."}), 500

@app.route("/stats", methods=["GET"])
def get_stats():
    vocab_size = 0
    doc_count = 0
    index_file = "search_index.pkl"
    
    if os.path.exists(index_file):
        try:
            with open(index_file, "rb") as f:
                import pickle
                vectorizer, matrix, file_names = pickle.load(f)
                vocab_size = len(vectorizer.vocabulary_) if hasattr(vectorizer, "vocabulary_") else 0
                doc_count = len(file_names)
        except Exception:
            pass
            
    # Calculate data directory size
    data_dir = "data"
    total_size = 0
    actual_files = 0
    if os.path.exists(data_dir):
        for file in os.listdir(data_dir):
            if file.endswith(".txt"):
                actual_files += 1
                try:
                    total_size += os.path.getsize(os.path.join(data_dir, file))
                except Exception:
                    pass
                    
    # Format size nicely
    size_formatted = f"{total_size} Bytes"
    if total_size > 1024 * 1024:
        size_formatted = f"{round(total_size / (1024 * 1024), 2)} MB"
    elif total_size > 1024:
        size_formatted = f"{round(total_size / 1024, 2)} KB"
        
    return jsonify({
        "documents_count": doc_count if doc_count > 0 else actual_files,
        "vocabulary_size": vocab_size,
        "corpus_disk_size": size_formatted,
        "last_index_time": time.ctime(os.path.getmtime(index_file)) if os.path.exists(index_file) else "N/A"
    })

if __name__ == "__main__":
    app.run(debug=True)
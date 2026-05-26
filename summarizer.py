import requests
import re
import os

# Load API key from environment variable (set in .env or hosting platform)
DEFAULT_API_KEY = os.environ.get("GROQ_API_KEY", "")

def summarize(text, query=None, custom_api_key=None, model="llama-3.3-70b-versatile"):
    api_key = custom_api_key if custom_api_key and custom_api_key.strip() else DEFAULT_API_KEY
    
    if not text or not text.strip():
        return "No search results or text context were found to synthesize an answer."
        
    url = "https://api.groq.com/openai/v1/chat/completions"
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    if query:
        prompt = (
            "You are an advanced AI search assistant. Synthesize a comprehensive, professional, and well-structured answer "
            "to the user query using the search context provided below. Highlight key points in bold, organize the response "
            "with bullet points or sections if needed, and cite facts by linking to their source titles when appropriate. "
            "Keep the tone clean and helpful. If the search context does not contain sufficient details to answer, state that "
            "but try your best to provide a helpful answer using general knowledge while clearly indicating what is general knowledge.\n\n"
            f"User Query: {query}\n\n"
            f"Search Context Sources:\n{text}\n\n"
            "Synthesized Answer (Markdown formatted):"
        )
    else:
        prompt = (
            "Summarize the following text in a structured, professional, and readable Markdown format. "
            "Use clear sections, highlights, and bullet points. Text to summarize:\n\n" + text
        )
        
    data = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You are a highly capable AI agent specialized in Semantic Search, Knowledge Synthesis, and RAG architectures."
            },
            {
                "role": "user",
                "content": prompt
            }
        ],
        "temperature": 0.3,
        "max_tokens": 1024
    }
    
    try:
        r = requests.post(url, headers=headers, json=data, timeout=12)
        if r.status_code != 200:
            return generate_local_fallback(text, query, f"HTTP Error {r.status_code}")
            
        response = r.json()
        if "choices" in response and len(response["choices"]) > 0:
            return response["choices"][0]["message"]["content"]
        else:
            return generate_local_fallback(text, query, "Empty choices array in API response.")
    except Exception as e:
        return generate_local_fallback(text, query, str(e))

def generate_local_fallback(text, query, error_details):
    # Parse text into paragraphs
    paragraphs = [p.strip() for p in text.split("\n") if len(p.strip()) > 40]
    
    # Filter by keywords if there's a query
    relevant = []
    if query:
        keywords = [w.lower() for w in re.sub(r'[^a-zA-Z0-9\s]', '', query).split() if len(w) > 3]
        for p in paragraphs:
            if any(k in p.lower() for k in keywords):
                # Don't add meta headers to bullet points
                if not p.startswith("Source URL:") and not p.startswith("Title:"):
                    relevant.append(p)
                    
    if not relevant:
        # Fallback to general first paragraphs that aren't meta-headers
        relevant = [p for p in paragraphs if not p.startswith("Source URL:") and not p.startswith("Title:")][:3]
        
    bullets = "\n".join([f"- {p}" for p in relevant[:3]])
    
    if not bullets:
        bullets = "- " + text[:250] + "..."
        
    warning_response = (
        "🤖 **[Local Context Extraction Fallback]**\n\n"
        "*(Note: The primary LLM API returned an error or timed out: `" + error_details + "`. "
        "We successfully fell back to a heuristic summary extracted directly from your local documents).* \n\n"
        "### Key Highlights from Context Sources:\n" + bullets + "\n\n"
        "---\n"
        "💡 *Interviewer Tip: You can supply your own Groq API Key in the **Settings** panel on the left sidebar to experience fully-synthesized LLM answers.*"
    )
    return warning_response
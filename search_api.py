import requests
from bs4 import BeautifulSoup
import urllib.parse

def web_search(query):
    if not query or not query.strip():
        return []
        
    results = []
    
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5"
    }
    
    try:
        # Use DuckDuckGo HTML Search which returns actual web search results for any query
        url = "https://html.duckduckgo.com/html/"
        params = {"q": query}
        r = requests.get(url, params=params, headers=headers, timeout=8)
        
        if r.status_code == 200:
            soup = BeautifulSoup(r.text, "html.parser")
            search_nodes = soup.find_all("div", class_="result")
            
            for node in search_nodes[:5]:
                title_node = node.find("a", class_="result__url")
                snippet_node = node.find("a", class_="result__snippet")
                
                if title_node:
                    title = title_node.get_text(strip=True)
                    href = title_node.get("href", "")
                    
                    # Clean up redirected URLs
                    if "/l/?uddg=" in href:
                        parsed = urllib.parse.urlparse(href)
                        query_params = urllib.parse.parse_qs(parsed.query)
                        if "uddg" in query_params:
                            href = query_params["uddg"][0]
                            
                    snippet = snippet_node.get_text(strip=True) if snippet_node else ""
                    
                    # Clean up title if it contains URL matching
                    if len(title) > 120:
                        title = title[:120] + "..."
                        
                    results.append({
                        "title": title,
                        "link": href,
                        "snippet": snippet
                    })
                    
        # If scraper results are empty (e.g. rate-limit or bot protection), try the JSON API fallback
        if not results:
            results = fallback_json_api(query)
            
    except Exception as e:
        print(f"Web scraper search failed, trying fallback: {str(e)}")
        results = fallback_json_api(query)
        
    return results

def fallback_json_api(query):
    try:
        url = "https://api.duckduckgo.com/"
        params = {"q": query, "format": "json"}
        r = requests.get(url, params=params, timeout=5)
        if r.status_code == 200:
            data = r.json()
            results = []
            
            # 1. Check abstract if it exists
            abstract_text = data.get("AbstractText", "")
            abstract_url = data.get("AbstractURL", "")
            if abstract_text:
                results.append({
                    "title": data.get("Heading", "Wikipedia Abstract"),
                    "link": abstract_url if abstract_url else "https://wikipedia.org",
                    "snippet": abstract_text
                })
                
            # 2. Add related topics
            for item in data.get("RelatedTopics", []):
                if len(results) >= 5:
                    break
                if "Text" in item and "FirstURL" in item:
                    results.append({
                        "title": item["Text"].split(" - ")[0] if " - " in item["Text"] else item["Text"][:50],
                        "link": item["FirstURL"],
                        "snippet": item["Text"]
                    })
            if results:
                return results
    except Exception as e:
        print(f"Fallback JSON API failed: {str(e)}")
        
    # Return premium mock search card to prevent crashing and guide user
    escaped_query = urllib.parse.quote(query)
    return [
        {
            "title": f"Web Search Results for '{query}'",
            "link": f"https://duckduckgo.com/?q={escaped_query}",
            "snippet": f"No immediate live answers found. Click the link to explore search results for '{query}' directly on DuckDuckGo."
        }
    ]
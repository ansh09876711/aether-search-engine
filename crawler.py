import os
import re
import requests
from bs4 import BeautifulSoup
from urllib.parse import urlparse

def url_to_filename(url):
    try:
        parsed = urlparse(url)
        domain = parsed.netloc.replace("www.", "")
        path = parsed.path.strip("/")
        if not path:
            slug = "home"
        else:
            slug = path.replace("/", "_")
            slug = re.sub(r'[^a-zA-Z0-9_\-]', '', slug)
        
        filename = f"{domain}_{slug}"
        filename = re.sub(r'_+', '_', filename).strip('_')
        return filename.lower() + ".txt"
    except Exception:
        # Fallback in case parsing fails
        return "crawled_page_" + str(hash(url)) + ".txt"

def crawl_url(url, output_dir="data"):
    # Create directory if it does not exist
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
        
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5"
    }
    
    try:
        r = requests.get(url, headers=headers, timeout=10)
        r.raise_for_status()
    except Exception as e:
        return False, f"Failed to retrieve page: {str(e)}"
        
    try:
        soup = BeautifulSoup(r.text, "html.parser")
        
        # Strip navigation, footers, script code, and styles for clean context
        for element in soup(["script", "style", "nav", "footer", "header", "aside", "form"]):
            element.decompose()
            
        # Get text
        lines = (line.strip() for line in soup.get_text().splitlines())
        chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
        clean_text = "\n".join(chunk for chunk in chunks if chunk)
        
        if len(clean_text) < 100:
            return False, "Page has insufficient text content (under 100 characters)."
            
        filename = url_to_filename(url)
        filepath = os.path.join(output_dir, filename)
        
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(f"Source URL: {url}\n")
            f.write(f"Title: {soup.title.string if soup.title else filename}\n\n")
            f.write(clean_text)
            
        return True, {
            "filename": filename,
            "filepath": filepath,
            "title": soup.title.string if soup.title else filename,
            "words": len(clean_text.split()),
            "chars": len(clean_text)
        }
    except Exception as e:
        return False, f"Failed to parse page: {str(e)}"

# Keep original batch script support just in case they run it directly
if __name__ == "__main__":
    urls = [
        "https://en.wikipedia.org/wiki/Python_(programming_language)",
        "https://en.wikipedia.org/wiki/Artificial_intelligence"
    ]
    print("Starting default crawl task...")
    for url in urls:
        success, res = crawl_url(url)
        if success:
            print(f"Crawled {url} -> {res['filename']} ({res['words']} words)")
        else:
            print(f"Failed to crawl {url}: {res}")
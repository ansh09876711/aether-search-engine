import os
import re
import pickle
from sklearn.metrics.pairwise import cosine_similarity

def load_index(index_path="search_index.pkl"):
    if not os.path.exists(index_path):
        return None, None, []
    try:
        with open(index_path, "rb") as f:
            return pickle.load(f)
    except Exception as e:
        print(f"Error loading index file: {str(e)}")
        return None, None, []

def search(query, index_path="search_index.pkl", data_dir="data"):
    if not query or not query.strip():
        return []
        
    vectorizer, matrix, file_names = load_index(index_path)
    
    if vectorizer is None or not file_names:
        return []
        
    try:
        query_vector = vectorizer.transform([query])
        scores = cosine_similarity(query_vector, matrix).flatten()
        
        ranked = sorted(zip(scores, file_names), reverse=True)
        
        results = []
        for score, file in ranked:
            # Limit to top 5 matches
            if len(results) >= 5:
                break
                
            # Filter out non-matching documents
            if score <= 0.001:
                continue
                
            filepath = os.path.join(data_dir, file)
            preview = ""
            source_url = "#"
            title = file
            
            if os.path.exists(filepath):
                try:
                    with open(filepath, "r", encoding="utf-8") as f:
                        lines = f.readlines()
                    
                    # Look for meta-headers written by crawler
                    for line in lines[:5]:
                        if line.startswith("Source URL: "):
                            source_url = line.replace("Source URL: ", "").strip()
                        elif line.startswith("Title: "):
                            title = line.replace("Title: ", "").strip()
                    
                    full_content = "".join(lines)
                    # Strip meta lines for preview
                    body_content = re.sub(r'^(Source URL|Title):.*$', '', full_content, flags=re.MULTILINE).strip()
                    
                    # Create clean preview and strip excessive whitespace
                    preview = re.sub(r'\s+', ' ', body_content)[:220]
                    if len(body_content) > 220:
                        preview += "..."
                except Exception as e:
                    preview = f"Error reading preview: {str(e)}"
            else:
                preview = "Source document file not found."
                
            results.append({
                "title": title,
                "filename": file,
                "score": float(score),
                "preview": preview,
                "link": source_url
            })
            
        return results
    except Exception as e:
        print(f"Error executing search search_engine: {str(e)}")
        return []
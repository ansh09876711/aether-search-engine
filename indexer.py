import os
import pickle
from sklearn.feature_extraction.text import TfidfVectorizer

def build_index(data_dir="data", index_path="search_index.pkl"):
    # Ensure standard directory exists
    if not os.path.exists(data_dir):
        os.makedirs(data_dir)
        
    files = [f for f in os.listdir(data_dir) if f.endswith(".txt")]
    
    if not files:
        # Graceful empty state representation
        vectorizer = TfidfVectorizer(stop_words="english")
        vectorizer.fit(["empty corpus placeholder index"])
        matrix = vectorizer.transform(["empty corpus placeholder index"])
        with open(index_path, "wb") as f:
            pickle.dump((vectorizer, matrix, []), f)
        return True, 0
        
    documents = []
    file_names = []
    
    for file in files:
        filepath = os.path.join(data_dir, file)
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                content = f.read()
                # Skip files with trivial content to prevent vectorizer errors
                if len(content.strip()) < 5:
                    continue
                documents.append(content)
            file_names.append(file)
        except Exception:
            continue
            
    if not documents:
        vectorizer = TfidfVectorizer(stop_words="english")
        vectorizer.fit(["empty corpus placeholder index"])
        matrix = vectorizer.transform(["empty corpus placeholder index"])
        with open(index_path, "wb") as f:
            pickle.dump((vectorizer, matrix, []), f)
        return True, 0
        
    try:
        vectorizer = TfidfVectorizer(stop_words="english")
        matrix = vectorizer.fit_transform(documents)
        
        with open(index_path, "wb") as f:
            pickle.dump((vectorizer, matrix, file_names), f)
        return True, len(file_names)
    except Exception as e:
        print(f"Error fitting TfidfVectorizer: {str(e)}")
        # Graceful error state
        return False, 0

if __name__ == "__main__":
    print("Rebuilding search index...")
    success, count = build_index()
    if success:
        print(f"Index successfully built with {count} documents!")
    else:
        print("Failed to build index.")
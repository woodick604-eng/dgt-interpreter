import os
import json
import pdfplumber

KB_DIR = "backend/knowledge_base"

def ingest_pdf(pdf_path):
    print(f"Processant {pdf_path}...")
    text = ""
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            text += page.extract_text() + "\n"
    
    # Save as markdown for better RAG processing
    filename = os.path.basename(pdf_path).replace(".pdf", ".md")
    target_path = os.path.join(KB_DIR, filename)
    
    with open(target_path, "w", encoding="utf-8") as f:
        f.write(text)
    
    print(f"Completat! Guardat a {target_path}")

if __name__ == "__main__":
    # Create KB dir if not exists
    if not os.path.exists(KB_DIR):
        os.makedirs(KB_DIR)
    
    # Process all PDFs in knowledge_base
    if os.path.exists(KB_DIR):
        for file in os.listdir(KB_DIR):
            if file.endswith(".pdf"):
                pdf_path = os.path.join(KB_DIR, file)
                ingest_pdf(pdf_path)
    
    # Process all PDFs in current directory
    for file in os.listdir("."):
        if file.endswith(".pdf"):
            ingest_pdf(file)

import os
import json
import io
import asyncio
from firebase_functions import https_fn, options
from PIL import Image, ImageDraw
import google.generativeai as genai
from prompts import SYSTEM_PROMPT, REDACTION_PROMPT

# Gemini Configuration
API_KEY = os.environ.get("GEMINI_API_KEY")
if API_KEY:
    genai.configure(api_key=API_KEY)

# We initialize the model inside the function or lazily to ensure secrets are available
def get_model():
    model_name = os.environ.get("GEMINI_MODEL", "gemini-3-flash-preview")
    return genai.GenerativeModel(model_name=model_name)

KB_DIR = os.path.join(os.path.dirname(__file__), "knowledge_base")

def get_rag_text(query: str):
    context = ""
    try:
        json_path = os.path.join(KB_DIR, "casuisticas.json")
        if os.path.exists(json_path):
            with open(json_path, "r") as f:
                kb = json.load(f)
                for k, v in kb.items():
                    if v["nombre"].lower() in query.lower():
                        context += f"\nCASUÍSTICA TROBADA: {json.dumps(v, indent=2)}"

        if os.path.exists(KB_DIR):
            # Always try to include the flowchart as it is the primary source of truth
            flowchart_path = os.path.join(KB_DIR, "diagramafluxe.md")
            if os.path.exists(flowchart_path):
                with open(flowchart_path, "r", encoding="utf-8") as f:
                    context += f"\nDIAGRAMA DE FLUXE (PRIORITARI):\n{f.read()[:3000]}\n"

            for file in os.listdir(KB_DIR):
                if file.endswith(".md") and file != "diagramafluxe.md":
                    with open(os.path.join(KB_DIR, file), "r", encoding="utf-8") as f:
                        content = f.read()
                        if any(word.lower() in content.lower() for word in query.split()):
                            context += f"\nCONTEXT DEL DOCUMENT {file}:\n{content[:2000]}..."
    except Exception as e:
        print(f"RAG Error: {e}")
    return context

def redact_image(content: bytes, model):
    img_part = {"mime_type": "image/png", "data": content}
    try:
        resp = model.generate_content([REDACTION_PROMPT, img_part], 
                                         generation_config={"response_mime_type": "application/json"})
        boxes = json.loads(resp.text).get("redactions", [])
    except Exception as e:
        print(f"Redaction Error: {e}")
        boxes = []
    
    img = Image.open(io.BytesIO(content))
    draw = ImageDraw.Draw(img)
    w, h = img.size
    for b in boxes:
        draw.rectangle([b[1]*w/1000, b[0]*h/1000, b[3]*w/1000, b[2]*h/1000], fill="black")
    
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()

@https_fn.on_request(secrets=["GEMINI_API_KEY"], memory=options.MemoryOption.GB_4, timeout_sec=240)
def interpret_function(req: https_fn.Request) -> https_fn.Response:
    if req.method == "OPTIONS":
        headers = {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "3600",
        }
        return https_fn.Response(status=204, headers=headers)

    headers = {"Access-Control-Allow-Origin": "*"}
    if req.method != "POST":
        return https_fn.Response("Only POST allowed", status=405, headers=headers)

    try:
        # Ensure API key is configured
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
             return https_fn.Response(json.dumps({"error": "Configuració incompleta: falta GEMINI_API_KEY"}), status=500, headers=headers, mimetype="application/json")
        
        genai.configure(api_key=api_key)
        model = get_model()

        files = req.files.getlist("file")
        if not files:
            return https_fn.Response(json.dumps({"error": "No s'han rebut fitxers"}), status=400, headers=headers, mimetype="application/json")
        
        redacted_parts = []
        
        # Process files SEQUENTIALLY to keep memory usage low
        for file in files:
            try:
                content = file.read()
                mime = file.content_type or ""
                
                if mime == "application/pdf" or file.filename.lower().endswith(".pdf"):
                    import pypdfium2 as pdfium
                    pdf = pdfium.PdfDocument(content)
                    for page_idx in range(len(pdf)):
                        page = pdf[page_idx]
                        # Scale 1.5 instead of 2 to save memory
                        bitmap = page.render(scale=1.5)
                        pil_img = bitmap.to_pil()
                        buf = io.BytesIO()
                        pil_img.save(buf, format="PNG")
                        img_bytes = buf.getvalue()
                        
                        redacted = redact_image(img_bytes, model)
                        redacted_parts.append({"mime_type": "image/png", "data": redacted})
                        
                        # Explicitly clear some memory
                        del bitmap, pil_img, buf, img_bytes
                else:
                    redacted = redact_image(content, model)
                    redacted_parts.append({"mime_type": "image/png", "data": redacted})
                
                # Help GC
                del content
            except Exception as e:
                print(f"Error processing individual file: {e}")
                continue
        
        if not redacted_parts:
             return https_fn.Response(json.dumps({"error": "No s'han pogut processar les imatges"}), status=400, headers=headers, mimetype="application/json")

        # 1. Multi-Image Classification
        class_prompt = "Identifica la casuística de Mossos de estas capturas combinadas:"
        class_resp = model.generate_content([class_prompt] + redacted_parts)
        
        # 2. RAG
        # Using a safer approach for text extraction
        tag_text = ""
        try: tag_text = class_resp.text
        except: pass
        
        rag_context = get_rag_text(tag_text)
        context_str = f"\nDOCUMENTS DE SUPORT TROBATS:\n{rag_context}" if rag_context else ""
        
        # 3. Final Multi-Image Analysis
        # Ensure we use the proper generation config for HTML to JSON safety
        final_resp = model.generate_content([prompt] + redacted_parts,
                                              generation_config={
                                                  "response_mime_type": "application/json",
                                                  "temperature": 0.1
                                              })
        
        # Cleanup before responding
        del redacted_parts
        
        return https_fn.Response(final_resp.text, status=200, headers=headers, mimetype="application/json")
    
    except Exception as e:
        import traceback
        error_msg = f"{str(e)}\n{traceback.format_exc()}"
        print(f"CRITICAL Function Error: {error_msg}")
        return https_fn.Response(json.dumps({"error": error_msg}), status=500, headers=headers, mimetype="application/json")

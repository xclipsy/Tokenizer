import os
import json
from datetime import datetime
from flask import Flask, render_template, request, jsonify
from tokenizer_engine import TokenizerEngine
from translation_engine import TranslationEngine
from prompt_engine import PromptEngine
from excel_processor_engine import ExcelProcessorEngine

app = Flask(__name__)

tokenizer_engine = TokenizerEngine()
translation_engine = TranslationEngine()
prompt_engine = PromptEngine()  # Local Ollama llama3.2 for "Mejorar Prompt"
excel_processor = ExcelProcessorEngine()

HISTORY_FILE = os.path.join(os.path.dirname(__file__), "history.json")

def load_history():
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []
    return []

def save_history(history_data):
    try:
        with open(HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump(history_data, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"Error saving history: {e}")

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = request.get_json() or {}
    message = data.get("message", "").strip()

    if not message:
        return jsonify({"error": "Message cannot be empty"}), 400

    # 1. Tokenize original prompt across models
    original_models_analysis = tokenizer_engine.analyze_all_models(message)

    # 2. Translate prompt to all target languages
    translations = translation_engine.translate_to_all_languages(message)

    # 3. Analyze tokenization for each language (counts only, fast)
    lang_comparatives = {}
    
    # Store token counts to evaluate best language
    token_counts_gpt4o = {}

    for code, lang_meta in translations.items():
        text = lang_meta['text']
        models_data = tokenizer_engine.analyze_counts(text)
        
        gpt4o_tokens = models_data['gpt4o']['token_count']
        gpt4_tokens = models_data['gpt4']['token_count']
        claude_tokens = models_data['claude35']['token_count']
        llama_tokens = models_data['llama3']['token_count']
        gemini_tokens = models_data['gemini15']['token_count']

        token_counts_gpt4o[code] = gpt4o_tokens

        # Character to Token ratio (characters per token)
        ctr = round(len(text) / gpt4o_tokens, 2) if gpt4o_tokens > 0 else 0

        lang_comparatives[code] = {
            'code': code,
            'name': lang_meta['name'],
            'flag': lang_meta['flag'],
            'text': text,
            'char_count': len(text),
            'ctr': ctr,
            'models': {
                'gpt4o': gpt4o_tokens,
                'gpt4': gpt4_tokens,
                'claude35': claude_tokens,
                'llama3': llama_tokens,
                'gemini15': gemini_tokens
            }
        }

    # 4. Determine Best (Most Token-Efficient) Language
    sorted_langs = sorted(token_counts_gpt4o.items(), key=lambda x: x[1])
    best_lang_code = sorted_langs[0][0]
    worst_lang_code = sorted_langs[-1][0]

    best_tokens = token_counts_gpt4o[best_lang_code]
    worst_tokens = token_counts_gpt4o[worst_lang_code]

    savings_pct = round(((worst_tokens - best_tokens) / worst_tokens) * 100, 1) if worst_tokens > 0 else 0.0

    best_lang_info = lang_comparatives[best_lang_code]
    worst_lang_info = lang_comparatives[worst_lang_code]

    # Generate custom advice insight
    if best_lang_code == 'en':
        insight_msg = "English subword tokenization is highly optimized in BPE vocabularies, making technical and concise prompts significantly cheaper."
    elif best_lang_code == 'es':
        insight_msg = "Spanish uses rich root inflections that compress concept representation into fewer subword tokens in this prompt."
    elif best_lang_code == 'pt':
        insight_msg = "Portuguese expresses this exact instruction with compact word roots, achieving high token efficiency."
    elif best_lang_code == 'de':
        insight_msg = "German compound nouns merge multiple words into singular conceptual units, saving subword split tokens."
    else:
        insight_msg = f"{best_lang_info['name']} achieves the highest character-to-token compression ratio for this specific prompt."

    best_language_recommendation = {
        'code': best_lang_code,
        'name': best_lang_info['name'],
        'flag': best_lang_info['flag'],
        'text': best_lang_info['text'],
        'best_tokens': best_tokens,
        'worst_tokens': worst_tokens,
        'worst_lang_name': worst_lang_info['name'],
        'savings_percentage': savings_pct,
        'tokens_saved': worst_tokens - best_tokens,
        'insight': insight_msg
    }

    # Prepare response payload
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    analysis_record = {
        'id': f"query_{int(datetime.now().timestamp() * 1000)}",
        'timestamp': timestamp,
        'original_prompt': message,
        'original_analysis': original_models_analysis,
        'lang_comparatives': lang_comparatives,
        'best_language': best_language_recommendation
    }

    # Save to history
    history = load_history()
    history.insert(0, analysis_record)
    save_history(history[:50]) # keep latest 50 queries

    return jsonify(analysis_record)

@app.route("/api/history", methods=["GET"])
def get_history():
    history = load_history()
    return jsonify(history)

@app.route("/api/history/clear", methods=["POST"])
def clear_history():
    save_history([])
    return jsonify({"status": "success", "message": "History cleared"})

@app.route("/api/mejorar", methods=["POST"])
def mejorar_prompt():
    """
    Improve a prompt locally with Ollama (llama3.2).
    Accepts: { message: str, temperature: float }
    Returns: { improved_prompt, explanation, model, temperature, ok }
    """
    data = request.get_json() or {}
    message = (data.get("message") or "").strip()
    temperature = data.get("temperature", 0.7)

    if not message:
        return jsonify({"error": "Message cannot be empty"}), 400

    readiness = prompt_engine.ensure_ready()
    if not readiness.get("ok"):
        return jsonify(readiness), 503

    result = prompt_engine.improve_prompt(message, temperature=temperature)
    if not result.get("ok"):
        return jsonify(result), 502

    return jsonify(result)


@app.route("/api/mejorar/chat", methods=["POST"])
def mejorar_chat():
    """
    Follow-up mini-chat: user requests more features / changes to the improved prompt.
    Accepts: { original_prompt, current_improved_prompt, message, history:[{role,content}], temperature }
    """
    data = request.get_json() or {}
    original_prompt = (data.get("original_prompt") or "").strip()
    current_improved_prompt = (data.get("current_improved_prompt") or "").strip()
    message = (data.get("message") or "").strip()
    history = data.get("history", []) or []
    temperature = data.get("temperature", 0.7)

    if not message:
        return jsonify({"error": "Message cannot be empty"}), 400
    if not current_improved_prompt:
        return jsonify({"error": "No improved prompt to extend. Run 'Mejorar Prompt' first."}), 400

    readiness = prompt_engine.ensure_ready()
    if not readiness.get("ok"):
        return jsonify(readiness), 503

    result = prompt_engine.chat_followup(
        original_prompt=original_prompt,
        current_improved_prompt=current_improved_prompt,
        user_message=message,
        history=history,
        temperature=temperature,
    )
    if not result.get("ok"):
        return jsonify(result), 502

    return jsonify(result)


@app.route("/api/health/ollama", methods=["GET"])
def ollama_health():
    """Quick check whether the local Ollama server is up."""
    return jsonify(prompt_engine.ensure_ready())

@app.route("/api/excel/process", methods=["POST"])
def process_excel():
    optent_tokens = request.form.get("optent_tokens", "true").lower() == "true"
    
    if "file" not in request.files:
        # Fallback to JSON path if sent via JSON
        data = request.get_json(silent=True) or {}
        path = data.get("path", "").strip()
        if 'optent_tokens' in data:
            optent_tokens = data.get("optent_tokens", True)
        
        if not path or not os.path.exists(path):
            return jsonify({"error": "No file uploaded or invalid path"}), 400
            
        job_id = excel_processor.process_file_or_folder(path, optent_tokens)
        return jsonify({"job_id": job_id})
        
    file = request.files["file"]
    if file.filename == '':
        return jsonify({"error": "Empty filename"}), 400
        
    temp_dir = os.path.join(os.path.dirname(__file__), "results", "temp_uploads")
    os.makedirs(temp_dir, exist_ok=True)
    temp_path = os.path.join(temp_dir, file.filename)
    file.save(temp_path)
    
    job_id = excel_processor.process_file_or_folder(temp_path, optent_tokens)
    return jsonify({"job_id": job_id})
    
@app.route("/api/excel/status/<job_id>", methods=["GET"])
def excel_status(job_id):
    status = excel_processor.get_progress(job_id)
    return jsonify(status)
    
@app.route("/api/excel/download/<job_id>", methods=["GET"])
def download_excel(job_id):
    from flask import send_file
    output_file = os.path.join(os.path.dirname(__file__), "results", f"processed_{job_id}.xlsx")
    if os.path.exists(output_file):
        return send_file(output_file, as_attachment=True)
    return jsonify({"error": "File not found"}), 404

if __name__ == "__main__":
    print("Starting AI Tokenizer Chat Server on http://127.0.0.1:5000")
    print(f"Local AI for 'Mejorar Prompt' -> Ollama model: {prompt_engine.model}")
    readiness = prompt_engine.ensure_ready()
    if readiness.get("ok"):
        print("[OK] Ollama server detected on http://127.0.0.1:11434")
    else:
        print(f"[WARN] {readiness.get('error')}")
    app.run(host="127.0.0.1", port=5000, debug=True)

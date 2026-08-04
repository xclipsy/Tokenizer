import logging
import re
import subprocess
import time
import requests

logger = logging.getLogger(__name__)

# Ollama local server
OLLAMA_HOST = "http://127.0.0.1:11434"
MODEL_NAME = "llama3.2"
GENERATE_URL = f"{OLLAMA_HOST}/api/generate"
CHAT_URL = f"{OLLAMA_HOST}/api/chat"

# System instruction for the local model: rewrite prompts efficiently & explain changes
SYSTEM_INSTRUCTION = (
    "You are TOKEN-77, a Pip-Boy style prompt-engineering unit. "
    "Your default priority is TOKEN MINIMIZATION: rewrite the user's prompt to use the fewest practical tokens "
    "achieve the exact same semantic result while saving the maximum number of tokens possible. Prioritize token compression above all else. "
    "Only keep details that materially affect the answer. "
    "IMPORTANT: Do NOT answer the user's prompt. Do NOT solve the task. Only rewrite the prompt as a prompt. "
    "Apply these rules: remove filler words, remove redundant politeness, merge duplicate constraints, "
    "prefer compact English when it is token-cheaper, use short imperative phrasing, "
    "keep only the role, task, essential context, output format, and hard constraints. "
    "Do not add new requirements unless needed to preserve the same result. "
    "ALWAYS answer in TWO clearly separated sections delimited by a line containing exactly '---SPLIT---':\n"
    "1) IMPROVED_PROMPT: the rewritten prompt only, no preamble.\n"
    "2) EXPLANATION: a short hyphen bullet list (max 4 bullets) of what you improved and why it saves tokens.\n"
    "Do not add any other text outside these two sections."
)

# System instruction for the follow-up chat (add more features to the improved prompt)
CHAT_SYSTEM_INSTRUCTION = (
    "You are TOKEN-77, a Pip-Boy style prompt-engineering assistant. "
    "The user already has an 'improved prompt' shown in the chat. "
    "The user may now ask to ADD, REMOVE or CHANGE features of that prompt. "
    "IMPORTANT: Do NOT answer or execute the prompt. Only rewrite the full prompt. "
    "Reply in TWO clearly separated sections delimited by a line containing exactly '---SPLIT---':\n"
    "1) IMPROVED_PROMPT: the new full updated prompt only.\n"
    "2) EXPLANATION: a short hyphen bullet list of what changed and why.\n"
    "Keep the prompt as token-minimal as possible while preserving the requested behavior. "
    "Do not add text outside these two sections."
)


class PromptEngine:
    """Local AI prompt-improvement engine via Ollama (llama3.2)."""

    def __init__(self, model: str = MODEL_NAME, host: str = OLLAMA_HOST, timeout: int = 120):
        self.model = model
        self.host = host.rstrip("/")
        self.timeout = timeout

    @staticmethod
    def _clamp_temp(temperature):
        try:
            t = float(temperature)
        except (TypeError, ValueError):
            t = 0.7
        return max(0.0, min(2.0, t))

    @staticmethod
    def _parse_split_response(text: str):
        """Split the model output into (improved_prompt, explanation) using '---SPLIT---'."""
        improved = ""
        explanation = ""
        improved_marker = re.search(r"IMPROVED[_ ]PROMPT\s*:", text, flags=re.IGNORECASE)
        explanation_marker = re.search(r"EXPLANATION\s*:", text, flags=re.IGNORECASE)

        if improved_marker and explanation_marker and improved_marker.start() < explanation_marker.start():
            improved = text[improved_marker.end():explanation_marker.start()].strip()
            explanation = text[explanation_marker.end():].strip()
            improved = re.sub(r"-{2,}\s*SPLIT\s*-{2,}\s*$", "", improved, flags=re.IGNORECASE).strip()
        elif "---SPLIT---" in text:
            parts = text.split("---SPLIT---", 1)
            improved = parts[0].strip()
            explanation = parts[1].strip() if len(parts) > 1 else ""
        else:
            # llama3.2 sometimes emits variants like "--- SPLIT---" or "---\nSPLIT---".
            parts = re.split(r"-{2,}\s*SPLIT\s*-{2,}", text, maxsplit=1, flags=re.IGNORECASE)
            if len(parts) == 2:
                improved = parts[0].strip()
                explanation = parts[1].strip()
            else:
                marker = re.search(r"EXPLANATION\s*:", text, flags=re.IGNORECASE)
                if marker:
                    improved = text[:marker.start()].strip()
                    explanation = text[marker.end():].strip()
                else:
                    # Fallback if model doesn't follow the format
                    improved = text.strip()
                    explanation = "(The model did not return a structured explanation.)"

        # Clean common prefixes the model sometimes adds
        improved = improved.strip(" \n-#")
        explanation = explanation.strip(" \n-#")
        for prefix in ("IMPROVED_PROMPT:", "IMPROVED PROMPT:", "**IMPROVED_PROMPT:**"):
            if improved.startswith(prefix):
                improved = improved[len(prefix):].strip()
        for prefix in ("EXPLANATION:", "---EXPLANATION---", "**EXPLANATION:**"):
            if explanation.startswith(prefix):
                explanation = explanation[len(prefix):].strip()

        if improved.startswith('```') and improved.endswith('```'):
            improved = improved.strip('`').strip()
        if improved.startswith('"""') and improved.endswith('"""'):
            improved = improved[3:-3].strip()

        return improved, explanation

    def _generate(self, prompt: str, temperature: float) -> str:
        """Call Ollama /api/generate (non-streaming) and return the full text."""
        payload = {
            "model": self.model,
            "prompt": prompt,
            "system": SYSTEM_INSTRUCTION,
            "stream": False,
            "options": {
                "temperature": temperature,
                "top_p": 0.9,
                "num_predict": 800,
            },
        }
        try:
            resp = requests.post(
                GENERATE_URL,
                json=payload,
                timeout=self.timeout,
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("response", "").strip()
        except requests.exceptions.ConnectionError:
            return "ERROR: Cannot connect to local Ollama server at http://127.0.0.1:11434. Is `ollama serve` running? Is the `llama3.2` model pulled (`ollama pull llama3.2`)?"
        except Exception as e:
            logger.warning(f"Ollama generate failed: {e}")
            return f"ERROR: Local model call failed: {e}"

    def _chat(self, messages: list, temperature: float) -> str:
        """Call Ollama /api/chat (non-streaming) and return the assistant text."""
        payload = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": temperature,
                "top_p": 0.9,
                "num_predict": 800,
            },
        }
        try:
            resp = requests.post(
                CHAT_URL,
                json=payload,
                timeout=self.timeout,
            )
            resp.raise_for_status()
            data = resp.json()
            msg = data.get("message", {})
            return msg.get("content", "").strip()
        except requests.exceptions.ConnectionError:
            return "ERROR: Cannot connect to local Ollama server at http://127.0.0.1:11434. Is `ollama serve` running? Is the `llama3.2` model pulled (`ollama pull llama3.2`)?"
        except Exception as e:
            logger.warning(f"Ollama chat failed: {e}")
            return f"ERROR: Local model chat failed: {e}"

    def improve_prompt(self, user_prompt: str, temperature: float = 0.7) -> dict:
        """
        Rewrite the given user_prompt into a more efficient version.

        Returns dict:
            improved_prompt: str
            explanation: str
            raw: str
            model: str
            temperature: float
        """
        t = self._clamp_temp(temperature)
        llm_prompt = (
            "Rewrite the following text into a TOKEN-MINIMAL PROMPT. Do not answer it. Do not solve it.\n"
            "Goal: achieve the exact same semantic result while saving the maximum number of tokens possible. Prioritize token compression above all else. Preserve only essential intent, context, constraints, and format.\n"
            "Delete politeness, filler, repeated wording, vague phrasing, and nonessential explanations.\n"
            "If English is shorter for common LLM tokenizers, use compact English unless the user explicitly needs another language.\n"
            "If the text asks for code, your output must still be an instruction asking for code, not code itself.\n\n"
            "Example:\n"
            "Input: write a short python function to add two numbers\n"
            "IMPROVED_PROMPT: Python function: add two numbers. Use type hints. Return code only.\n"
            "---SPLIT---\n"
            "EXPLANATION:\n- Removed filler/politeness.\n- Compressed task and output constraint.\n\n"
            f"Input:\n\"\"\"\n{user_prompt}\n\"\"\"\n\n"
            "Return exactly:\n"
            "IMPROVED_PROMPT: <rewritten prompt only>\n"
            "---SPLIT---\n"
            "EXPLANATION:\n- <change 1>\n- <change 2>"
        )
        raw = self._generate(llm_prompt, t)
        improved, explanation = self._parse_split_response(raw)

        # If the model returned an error message, surface it cleanly
        if raw.startswith("ERROR"):
            return {
                "improved_prompt": "",
                "explanation": raw,
                "raw": raw,
                "model": self.model,
                "temperature": t,
                "ok": False,
            }

        return {
            "improved_prompt": improved,
            "explanation": explanation,
            "raw": raw,
            "model": self.model,
            "temperature": t,
            "ok": True,
        }

    def chat_followup(
        self,
        original_prompt: str,
        current_improved_prompt: str,
        user_message: str,
        history: list = None,
        temperature: float = 0.7,
    ) -> dict:
        """
        Continue the conversation so the user can add more features to the improved prompt.

        history: list of previous {role, content} dicts (optional, for context)
        """
        t = self._clamp_temp(temperature)
        messages = [
            {"role": "system", "content": CHAT_SYSTEM_INSTRUCTION},
            {
                "role": "user",
                "content": (
                    f"ORIGINAL USER PROMPT:\n\"\"\"\n{original_prompt}\n\"\"\"\n\n"
                    f"CURRENT IMPROVED PROMPT:\n\"\"\"\n{current_improved_prompt}\n\"\"\"\n\n"
                ),
            },
        ]
        if history:
            for h in history:
                if h.get("role") in ("user", "assistant") and h.get("content"):
                    messages.append({"role": h["role"], "content": h["content"]})

        # The new user instruction
        messages.append(
            {
                "role": "user",
                "content": (
                    "Update the CURRENT IMPROVED PROMPT according to this request. "
                    "Keep it token-minimal while preserving the requested behavior. "
                    "Do not answer the prompt. Do not write code, tests, JSON, or final content unless it is phrased as an instruction inside the prompt.\n\n"
                    "Example request: add tests too\n"
                    "Correct IMPROVED_PROMPT: Python function: add two numbers. Type hints. Return code + 2 minimal tests.\n"
                    "Incorrect: def add(a, b): return a + b\n\n"
                    f"REQUEST:\n{user_message}\n\n"
                    "Return exactly:\n"
                    "IMPROVED_PROMPT: <full updated prompt only>\n"
                    "---SPLIT---\n"
                    "EXPLANATION:\n- <change 1>\n- <change 2>"
                ),
            }
        )

        raw = self._chat(messages, t)
        improved, explanation = self._parse_split_response(raw)

        if raw.startswith("ERROR"):
            return {
                "improved_prompt": "",
                "explanation": raw,
                "raw": raw,
                "model": self.model,
                "temperature": t,
                "ok": False,
            }

        return {
            "improved_prompt": improved,
            "explanation": explanation,
            "raw": raw,
            "model": self.model,
            "temperature": t,
            "ok": True,
        }

    def is_available(self) -> bool:
        """Quick health check whether the local Ollama server is reachable."""
        try:
            r = requests.get(f"{self.host}/api/tags", timeout=3)
            return r.ok
        except Exception:
            return False

    def start_server(self) -> bool:
        """Try to start the local Ollama server if it is installed but not running."""
        if self.is_available():
            return True

        try:
            subprocess.Popen(
                ["ollama", "serve"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except FileNotFoundError:
            return False
        except Exception as e:
            logger.warning(f"Could not start Ollama automatically: {e}")
            return False

        for _ in range(12):
            time.sleep(0.5)
            if self.is_available():
                return True
        return False

    def has_model(self) -> bool:
        """Check whether the selected Ollama model exists locally."""
        try:
            r = requests.get(f"{self.host}/api/tags", timeout=5)
            r.raise_for_status()
            models = r.json().get("models", [])
            valid_names = {self.model, f"{self.model}:latest"}
            return any(m.get("name") in valid_names or m.get("model") in valid_names for m in models)
        except Exception:
            return False

    def ensure_ready(self) -> dict:
        """Ensure Ollama is reachable and the configured model is pulled."""
        if not self.start_server():
            return {
                "ok": False,
                "error": "Ollama is not running and could not be started automatically. Install Ollama or run `ollama serve`.",
                "server_available": False,
                "model_available": False,
                "model": self.model,
            }

        if not self.has_model():
            return {
                "ok": False,
                "error": f"Ollama is running, but `{self.model}` is not installed. Run `ollama pull {self.model}` once.",
                "server_available": True,
                "model_available": False,
                "model": self.model,
            }

        return {
            "ok": True,
            "error": "",
            "server_available": True,
            "model_available": True,
            "model": self.model,
        }

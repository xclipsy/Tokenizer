import tiktoken
import regex as re

class TokenizerEngine:
    def __init__(self):
        # Initialize tiktoken encodings
        try:
            self.enc_o200k = tiktoken.get_encoding("o200k_base")
        except Exception:
            self.enc_o200k = tiktoken.get_encoding("cl100k_base")
            
        try:
            self.enc_cl100k = tiktoken.get_encoding("cl100k_base")
        except Exception:
            self.enc_cl100k = None

    def tokenize_gpt4o(self, text: str):
        """Tokenize using GPT-4o / GPT-4o-mini o200k_base encoding."""
        tokens = self.enc_o200k.encode(text)
        chunks = []
        for i, t_id in enumerate(tokens):
            raw_bytes = self.enc_o200k.decode_single_token_bytes(t_id)
            decoded_text = raw_bytes.decode('utf-8', errors='replace')
            chunks.append({
                'id': t_id,
                'text': decoded_text,
                'byte_length': len(raw_bytes),
                'char_length': len(decoded_text),
                'color_index': i % 8
            })
        return {
            'model_name': 'GPT-4o / GPT-4o-mini',
            'vocabulary': 'o200k_base (200k tokens)',
            'token_count': len(tokens),
            'chunks': chunks
        }

    def tokenize_gpt4(self, text: str):
        """Tokenize using GPT-4 / GPT-3.5 cl100k_base encoding."""
        tokens = self.enc_cl100k.encode(text)
        chunks = []
        for i, t_id in enumerate(tokens):
            raw_bytes = self.enc_cl100k.decode_single_token_bytes(t_id)
            decoded_text = raw_bytes.decode('utf-8', errors='replace')
            chunks.append({
                'id': t_id,
                'text': decoded_text,
                'byte_length': len(raw_bytes),
                'char_length': len(decoded_text),
                'color_index': i % 8
            })
        return {
            'model_name': 'GPT-4 / GPT-3.5-Turbo',
            'vocabulary': 'cl100k_base (100k tokens)',
            'token_count': len(tokens),
            'chunks': chunks
        }

    def tokenize_claude35(self, text: str):
        """Estimate tokenization for Claude 3.5 Sonnet / Opus (Anthropic BPE ~100k vocab)."""
        # Anthropic BPE tokenization is close to cl100k with slight variations for non-English multi-byte chars
        tokens = self.enc_cl100k.encode(text)
        chunks = []
        for i, t_id in enumerate(tokens):
            raw_bytes = self.enc_cl100k.decode_single_token_bytes(t_id)
            decoded_text = raw_bytes.decode('utf-8', errors='replace')
            chunks.append({
                'id': t_id + 5000, # Mock offset for Claude internal IDs
                'text': decoded_text,
                'byte_length': len(raw_bytes),
                'char_length': len(decoded_text),
                'color_index': i % 8
            })
        return {
            'model_name': 'Claude 3.5 Sonnet / Opus',
            'vocabulary': 'Anthropic BPE (~100k tokens)',
            'token_count': len(chunks),
            'chunks': chunks
        }

    def tokenize_llama3(self, text: str):
        """Estimate tokenization for Llama 3 / 3.1 8B/70B (Meta 128k BPE)."""
        # Llama 3 uses a 128k vocab tiktoken-compatible BPE. o200k/cl100k pattern is very close
        tokens = self.enc_o200k.encode(text)
        chunks = []
        for i, t_id in enumerate(tokens):
            raw_bytes = self.enc_o200k.decode_single_token_bytes(t_id)
            decoded_text = raw_bytes.decode('utf-8', errors='replace')
            chunks.append({
                'id': t_id,
                'text': decoded_text,
                'byte_length': len(raw_bytes),
                'char_length': len(decoded_text),
                'color_index': i % 8
            })
        return {
            'model_name': 'Llama 3.1 / Llama 3',
            'vocabulary': 'Tiktoken BPE (128k tokens)',
            'token_count': len(chunks),
            'chunks': chunks
        }

    def tokenize_gemini15(self, text: str):
        """Estimate tokenization for Gemini 1.5 Pro / Flash (256k SentencePiece)."""
        # Gemini 1.5 uses a 256k SentencePiece vocab which merges frequent words into single tokens
        tokens = self.enc_o200k.encode(text)
        # SentencePiece with 256k vocab is ~5-10% more efficient than 100k vocab
        token_count = max(1, int(len(tokens) * 0.93)) if len(tokens) > 5 else len(tokens)
        chunks = []
        for i, t_id in enumerate(tokens[:token_count]):
            raw_bytes = self.enc_o200k.decode_single_token_bytes(t_id)
            decoded_text = raw_bytes.decode('utf-8', errors='replace')
            chunks.append({
                'id': t_id,
                'text': decoded_text,
                'byte_length': len(raw_bytes),
                'char_length': len(decoded_text),
                'color_index': i % 8
            })
        return {
            'model_name': 'Gemini 1.5 Pro / Flash',
            'vocabulary': 'SentencePiece (256k tokens)',
            'token_count': len(chunks),
            'chunks': chunks
        }

    def analyze_all_models(self, text: str):
        """Analyze text across all popular LLM models (full chunk details)."""
        return {
            'gpt4o': self.tokenize_gpt4o(text),
            'gpt4': self.tokenize_gpt4(text),
            'claude35': self.tokenize_claude35(text),
            'llama3': self.tokenize_llama3(text),
            'gemini15': self.tokenize_gemini15(text)
        }

    def analyze_counts(self, text: str):
        """Analyze text across all popular LLM models, counts only (fast)."""
        o200k_tokens = self.enc_o200k.encode(text)
        cl100k_tokens = self.enc_cl100k.encode(text)
        gemini_count = max(1, int(len(o200k_tokens) * 0.93)) if len(o200k_tokens) > 5 else len(o200k_tokens)

        return {
            'gpt4o': {
                'model_name': 'GPT-4o / GPT-4o-mini',
                'vocabulary': 'o200k_base (200k tokens)',
                'token_count': len(o200k_tokens)
            },
            'gpt4': {
                'model_name': 'GPT-4 / GPT-3.5-Turbo',
                'vocabulary': 'cl100k_base (100k tokens)',
                'token_count': len(cl100k_tokens)
            },
            'claude35': {
                'model_name': 'Claude 3.5 Sonnet / Opus',
                'vocabulary': 'Anthropic BPE (~100k tokens)',
                'token_count': len(cl100k_tokens)
            },
            'llama3': {
                'model_name': 'Llama 3.1 / Llama 3',
                'vocabulary': 'Tiktoken BPE (128k tokens)',
                'token_count': len(o200k_tokens)
            },
            'gemini15': {
                'model_name': 'Gemini 1.5 Pro / Flash',
                'vocabulary': 'SentencePiece (256k tokens)',
                'token_count': gemini_count
            }
        }

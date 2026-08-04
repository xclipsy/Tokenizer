import logging
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from deep_translator import GoogleTranslator

logger = logging.getLogger(__name__)

SUPPORTED_LANGUAGES = {
    'en': {'name': 'English', 'flag': '🇺🇸', 'code': 'en'},
    'es': {'name': 'Spanish', 'flag': '🇪🇸', 'code': 'es'},
    'pt': {'name': 'Portuguese', 'flag': '🇧🇷', 'code': 'pt'},
    'fr': {'name': 'French', 'flag': '🇫🇷', 'code': 'fr'},
    'de': {'name': 'German', 'flag': '🇩🇪', 'code': 'de'},
    'it': {'name': 'Italian', 'flag': '🇮🇹', 'code': 'it'}
}

class TranslationEngine:
    def __init__(self):
        self.cache = {}
        self._cache_lock = Lock()

    def translate_text(self, text: str, target_lang_code: str) -> str:
        """Translate text to the specified target language with in-memory caching."""
        if not text or len(text.strip()) == 0:
            return text

        cache_key = (text.strip(), target_lang_code)
        with self._cache_lock:
            if cache_key in self.cache:
                return self.cache[cache_key]

        try:
            translator = GoogleTranslator(source='auto', target=target_lang_code)
            translated = translator.translate(text)
            res = translated if translated else text
            with self._cache_lock:
                self.cache[cache_key] = res
            return res
        except Exception as e:
            logger.warning(f"Translation failed for {target_lang_code}: {e}")
            return text

    def translate_to_all_languages(self, text: str):
        """
        Translate input text to all supported languages concurrently.
        Returns a dict of language_code -> {name, flag, translated_text}
        """
        results = {}

        def do_translate(code):
            meta = SUPPORTED_LANGUAGES[code]
            translated = self.translate_text(text, code)
            return code, {
                'code': code,
                'name': meta['name'],
                'flag': meta['flag'],
                'text': translated,
                'char_count': len(translated)
            }

        with ThreadPoolExecutor(max_workers=len(SUPPORTED_LANGUAGES)) as executor:
            for code, lang_meta in executor.map(do_translate, SUPPORTED_LANGUAGES.keys()):
                results[code] = lang_meta
        return results

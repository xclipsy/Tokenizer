# 🧠 CONTEXTO COMPLETO DEL PROYECTO PARA LLM

> **Instrucción para el LLM:** Este documento contiene el contexto completo de arquitectura, código, historia de usuario, optimizaciones y dependencias del proyecto **TokenizerLab**. Léelo íntegramente para comprender el funcionamiento y continuar con el desarrollo o mantenimiento sin perder información.

---

## 📌 1. Información General y Propósito del Proyecto

* **Nombre del Proyecto:** TokenizerLab - AI Multilingual Token Optimization Suite
* **Tecnologías Core:** Python 3.13+, Flask, Pandas, Tiktoken, Deep-Translator, OpenPyXL, HTML5, CSS3 Vanilla (Estilo Retro CRT Pip-Boy), JavaScript ES6.
* **Integración Local AI:** Ollama (`llama3.2`) en `http://127.0.0.1:11434` para el modal de *"Mejorar Prompt"*.
* **Propósito:** Analizar, comparar y optimizar el uso de tokens y los costos en dólares ($USD) para prompts y datasets masivos de reseñas en formato Excel/CSV sobre arquitecturas de LLM (GPT-4o, GPT-4, Claude 3.5, Llama 3.1, Gemini 1.5).

---

## 📂 2. Estructura de Archivos del Proyecto

```text
Tokenizer + Excel/
├── app.py                      # Servidor Flask REST API (rutas /api/analyze, /api/excel/*, /api/mejorar)
├── run.py                      # Script de arranque principal (puerto 5000, apertura de navegador)
├── excel_processor_engine.py   # Motor de ingesta masiva, deduplicación, traducción y cálculo económico (HU-012)
├── tokenizer_engine.py         # Motor de tokenización multimodelo con tiktoken (o200k_base, cl100k_base)
├── prompt_engine.py            # Motor de conexión con Ollama local (llama3.2) para reescritura de prompts
├── translation_engine.py       # Motor de traducción multilingüe con deep-translator (con caché en memoria)
├── requirements.txt            # Dependencias del proyecto (flask, pandas, tiktoken, deep-translator, etc.)
├── EXPLICACION_OPTIMIZACION.md  # Documento explicativo técnico de las optimizaciones aplicadas
├── CONTEXTO_PROYECTO_LLM.md    # Este archivo de contexto completo para transferir a otros LLM
├── example/                    # Datasets de prueba (ej. resenas_productos_50k.xlsx)
├── results/                    # Carpeta de salida de los Excel estructurados procesados (processed_<job_id>.xlsx)
├── static/                     # Archivos estáticos (style.css CRT retro, script.js)
└── templates/                  # Vistas HTML (index.html)
```

---

## 📋 3. Especificaciones de la Historia de Usuario (HU-012)

### **Título:** Ingesta flexible de datos y optimización opcional de tokens para análisis de reseñas en Excel
* **Epic:** Infraestructura de Procesamiento de LLM & Ingesta de Datos

### **Criterios de Aceptación Cumplidos (Definition of Done):**
1. **Ingesta Flexible:**
   * **Modo Directo:** Cargar archivo `.xlsx` o `.csv` mediante el botón `PROCESS EXCEL`.
   * **Modo Lote:** Indicar una ruta de carpeta local para consolidar múltiples hojas de cálculo.
   * **Auto-detección de columnas:** Reconoce nombres como `reseña`, `resea`, `comentario`, `text`, `description`, `feedback`, etc.
2. **Pipeline Opcional (`optent_tokens: True/False`):**
   * **Si `True`:** Traduce las reseñas al inglés y calcula los tokens con `o200k_base` (GPT-4o), logrando ~25% de ahorro en tokens.
   * **Si `False`:** Procesa el texto original en español sin modificar.
3. **Análisis Económico & Salida Estructurada:**
   * Calcula el volumen total de tokens y la diferencia de costo ($USD a **$2.50 por millón de tokens**) proyectado para **10,000 reseñas/día**.
   * Exporta a `results/processed_<job_id>.xlsx` manteniendo las columnas de metadatos originales (`id_cliente`, `cliente`, `ciudad`, `producto`) e incorporando:
     * `category`: Sentimiento (*VERY GOOD*, *GOOD*, *MID*, *BAD*, *VERY BAD*).
     * `optimized_text`: Reseña traducida y comprimida en inglés.
     * `original_tokens` / `optimized_tokens`: Conteo de tokens BPE.
     * `error_type` / `component`: Clasificación semántica del problema (`delivery_service`, `hardware_build`, `pricing_and_offer`, `product_design`, `app_lifecycle`).

---

## ⚡ 4. Arquitectura y Optimizaciones Aplicadas

1. **Limpieza de Nulos (`NaN`):** Filtra filas vacías descartando 12,442 celdas vacías en un dataset de 50k filas, procesando exactamente 37,558 reseñas válidas.
2. **Deduplicación & Vectorización en Pandas:** Tokenización mediante `o200k_base` ejecutada sobre arreglos vectorizados (`map()`), logrando procesar 50,000 filas en **14.59 segundos**.
3. **Traducción Híbrida Anti-Bloqueo:** Mapeo de cláusulas recurrentes en memoria + traducción en lote con soporte para fallbacks, evitando errores HTTP 429 (`TooManyRequests`) de la API de Google.
4. **Resiliencia en Frontend:** `pollExcelStatus` en `script.js` posee reintentos exponenciales (hasta 5 veces) ante latencias de red.

---

## 🛠️ 5. Cómo Ejecutar el Proyecto

### Requisitos Previos:
```bash
python -m venv venv
venv\Scripts\activate       # En Windows
pip install -r requirements.txt
```

### Iniciar Servidor:
```bash
python run.py
```
* Servidor activo en `http://127.0.0.1:5000/`.
* Cierre limpio mediante `Ctrl + C` (captura `KeyboardInterrupt`).

---

## 👥 6. Resumen de Cambios Recientes (Changelog)

* **v1.0.0:** Implementación inicial de tokenizador multimodelo y visualizador CRT.
* **v1.1.0:** Integración de Ollama local (`llama3.2`) para *Mejorar Prompt*.
* **v1.2.0:** Desarrollo de la Historia de Usuario HU-012 (procesamiento de Excel, deduplicación y cálculo financiero).
* **v1.3.0 (Actual):** Optimización masiva para datasets de 50,000+ filas:
  * Eliminación de codificación con emojis para compatibilidad Windows CP1252.
  * Traducción rápida a inglés en columna `optimized_text`.
  * Clasificación semántica de la columna `component` (`delivery_service`, `hardware_build`, etc.).
  * Tiempo de ejecución reducido a 14.59 segundos.

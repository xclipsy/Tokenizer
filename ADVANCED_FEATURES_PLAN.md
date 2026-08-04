# Advanced Analytics Implementation Plan

This document outlines the step-by-step implementation plan for the new advanced analytics features for the dashboard.

## 1. Sentiment by Product (Stacked Bar Chart)
**Goal:** Show a breakdown of sentiments (VERY GOOD to VERY BAD) for the top 5 most reviewed products.
*   **Backend (`excel_processor_engine.py`):**
    *   Group the pandas dataframe by both `producto` and `category`.
    *   Calculate the size of each group and unstack it into a dictionary where keys are the top 5 products, and values are objects mapping sentiments to their counts.
    *   Add this dictionary to the `results["dashboard"]["sentiment_by_product"]` payload.
*   **Frontend (`script.js`):**
    *   Add a new `<canvas id="sentimentByProductChart">` to the HTML template in `script.js`.
    *   Initialize a Chart.js stacked bar chart using the new data structure.

## 2. Topic / Keyword Extraction
**Goal:** Extract the most frequently mentioned keywords (e.g., "delivery", "quality", "price") and visualize them.
*   **Backend (`excel_processor_engine.py`):**
    *   Define a list of trackable keywords (e.g., *calidad, precio, entrega, lento, roto, excelente, etc.*).
    *   Iterate over the `optimized_text` column and count the occurrences of each keyword.
    *   Take the top 10 most frequent keywords and add them to `results["dashboard"]["top_keywords"]`.
*   **Frontend (`script.js`):**
    *   Add a new `<canvas id="keywordsChart">` for a horizontal bar chart displaying the top 10 keywords and their frequencies.

## 3. Time-Series Trends (Date-based Analytics)
**Goal:** Track review volume and average sentiment over time.
*   **Backend (`excel_processor_engine.py`):**
    *   Update the `_detect_text_column` logic to also look for a date column (candidates: *fecha, date, timestamp, creado*).
    *   If a date column is found, group the data by month or week.
    *   Count total reviews per period and calculate a numerical sentiment score average.
    *   Add to `results["dashboard"]["time_series"]`.
*   **Frontend (`script.js`):**
    *   If `time_series` data exists, render a Line Chart showing the trend line. If no date column is found, hide the chart.

## 4. Interactive Dashboard Filters
**Goal:** Allow users to filter the entire dashboard by a specific product or sentiment.
*   **Frontend (`script.js`):**
    *   Add HTML `<select>` dropdowns for "Filter by Product" and "Filter by Sentiment" above the charts.
    *   Store the raw `results` data in a global JavaScript variable.
    *   When a dropdown changes, filter the raw data and dynamically call the `renderCharts()` function to redraw all charts (Most Sold, Sentiment, Keywords, etc.) with the filtered dataset.

## 5. Export Dashboard as PDF / Image
**Goal:** Allow users to download the visual dashboard to share with teams.
*   **Libraries:** Add `html2canvas` and `jsPDF` via CDN to `index.html`.
*   **Frontend (`script.js`):**
    *   Add a "Download Dashboard as PDF" button.
    *   When clicked, trigger `html2canvas` to take a screenshot of the `#excel-results-container`.
    *   Pass the canvas image to `jsPDF` and automatically trigger a download of `dashboard_report.pdf`.

## Execution Priority
1. **Phase 1:** Sentiment by Product & Keyword Extraction (High impact, purely data-driven).
2. **Phase 2:** Export Dashboard as PDF (High utility for reporting).
3. **Phase 3:** Interactive Filters & Time-Series Trends (Requires more complex state management and date parsing).

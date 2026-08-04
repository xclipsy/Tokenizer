# Dashboard and Excel Export Implementation Plan

This document outlines the plan to implement a new dashboard with graphical analytics and a deduplicated Excel export feature.

## 1. Overview
The goal is to create a visual dashboard for product and review analytics, alongside a robust Excel export functionality that categorizes products and deduplicates reviews.

## 2. Graphical Dashboard Features
The dashboard will include the following visualizations:
*   **Most Sold Products:** A bar chart or pie chart displaying the top-selling products.
*   **Best Reviewed Products:** A visualization highlighting the products with the highest average ratings or most positive feedback.
*   **Total Reviews Counter:** A distinct graphic/metric card showing the total number of reviews across all products.
*   **Review Sentiment Distribution:** A chart (e.g., donut chart or bar chart) categorizing all reviews into five sentiment buckets:
    *   **EXCELLENT**
    *   **GOOD**
    *   **MID**
    *   **BAD**
    *   **VERY BAD**

## 3. Excel (xlsx) Export Feature
A download button will be implemented to generate and download an Excel report.
*   **Grouping:** The Excel file will list products organized by their respective categories.
*   **Review Deduplication:** The export logic will include a deduplication filter. This ensures that if the exact same review text is submitted multiple times (e.g., 30 times) across different products or by different clients, it will only appear once in the report to avoid clutter and redundancy.

## 4. Proposed Technical Stack & Libraries
*   **Frontend Graphics:** Chart.js, Recharts, or Plotly (depending on the frontend framework) to render the charts.
*   **Backend Excel Generation:** `openpyxl` or `pandas` in Python to generate the `.xlsx` file, structure the data by category, and apply the review deduplication logic.
*   **Data Processing:** Pandas (Python) or SQL queries to aggregate sales data, calculate sentiments, and deduplicate reviews before generating the Excel file.

## 5. Next Steps
1.  **Data Modeling:** Ensure the database or data source has the necessary fields (sales count, review text, sentiment/rating, category, client ID).
2.  **API Development:** Create backend endpoints to serve the aggregated data for the charts.
3.  **Export Logic:** Implement the deduplication and categorization script for the Excel generation.
4.  **UI/UX Implementation:** Build the frontend dashboard and integrate the download button.

# Parumleo Orient Compensation Dashboard

This is a static GitHub Pages-ready prototype.

## Files

- `index.html`: dashboard entry point
- `styles.css`: interface styling
- `app.js`: dashboard logic
- `assets/dashboard-data.json`: generated company, employee, and compensation data
- `assets/market-data.xlsx`: market workbook checked every 30 seconds
- `assets/employees.xlsx`: employee workbook reference copy
- `assets/news-topics.json`: editable news-monitor topics

## Publish on GitHub Pages

Upload this folder to a repository and enable GitHub Pages for the branch/folder that contains `index.html`.

The market update notification works by checking `assets/market-data.xlsx` every 30 seconds. When the compensation specialist replaces that workbook in the repository, users will see a refresh prompt.

The news tab reads `assets/news-topics.json`. The "Open Topics JSON" button opens that file so the configured topics can be edited in the repository.

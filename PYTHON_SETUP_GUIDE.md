# AP Tourism AI Assistant - Python Setup Guide

This guide will help you set up and run the Python version of the AP Tourism Assistant, which now includes **interactive map generation**.

## Prerequisites

1.  **Python 3.9+**: Ensure you have Python installed.
2.  **Google Cloud Project**: You need a Google Cloud project with the **Gemini API** enabled.
3.  **API Key**: Get your API key from [Google AI Studio](https://aistudio.google.com/).

## Installation

1.  Open your terminal or command prompt.
2.  Navigate to the project folder:
    ```bash
    cd "c:/Users/abcom/Documents/AP Tourism/claude_demo/travel_assistant/files"
    ```
3.  Install the required Google Gen AI library:
    ```bash
    pip install google-genai
    ```

## Configuration

You need to set your `GEMINI_API_KEY` as an environment variable.

**Windows (PowerShell):**
```powershell
$env:GEMINI_API_KEY="your_actual_api_key_here"
```

**Windows (Command Prompt):**
```cmd
set GEMINI_API_KEY=your_actual_api_key_here
```

*(Optional)* If you have a specific Google Maps API Key you want to use for the generated maps (otherwise it uses a demo key):
```powershell
$env:GOOGLE_MAPS_API_KEY="your_maps_key_here"
```

## Running the Assistant

Execute the script:

```bash
python ap_tourism_bot.py
```

## How to Usage

1.  **Start the Chat**: The bot will welcome you.
2.  **Ask for a Trip**: Try saying:
    > "Plan a 3-day road trip from Vijayawada to Araku Valley."
3.  **View the Map**:
    - The bot will generate a text plan.
    - It will also automatically generate a file named **`trip_map.html`** in the same folder.
    - This file should open automatically in your browser. If not, double-click it.
    - The map will show the **driving route** connecting all the places in your itinerary! 🚗🗺️

## Troubleshooting

-   **`403 Permission Denied`**: Check if your API key is valid and has access to the `gemini-2.0-flash-exp` (or the model specified in the script).
-   **Map not loading**: Only a gray background? The demo Google Maps key might have exceeded its quota. You might need to provide your own valid Google Maps JavaScript API key.

# AP Tourism AI Assistant - Setup Guide

## Quick Start (3 steps)

### 1. Install Dependencies

```bash
cd "c:\Users\abcom\Documents\AP Tourism\claude_demo\travel_assistant\files"
npm install
```

### 2. Configure API Keys

Edit the `.env` file and set your keys:

```env
# Required
GEMINI_API_KEY=your_gemini_api_key_here

# Optional (enables interactive maps with route rendering)
GOOGLE_MAPS_API_KEY=your_google_maps_key_here
```

**Get your API keys:**
- **Gemini**: [Google AI Studio](https://aistudio.google.com/app/apikey)
- **Google Maps**: [Google Cloud Console](https://console.cloud.google.com) → Enable "Maps JavaScript API" & "Directions API"

### 3. Run

```bash
npm start
```

Open **http://localhost:3000** in your browser.

---

## Architecture

```
┌─────────────────────────────────┐
│       Frontend (HTML/React)     │
│  - Voice input/output           │
│  - Image upload                 │
│  - Route map (Directions API)   │
│  - Booking modal                │
└──────────────┬──────────────────┘
               │ /api/chat
┌──────────────▼──────────────────┐
│     Backend (Node.js/Express)   │
│  - Session memory               │
│  - User profile learning        │
│  - Structured JSON parsing      │
└──────────────┬──────────────────┘
               │
┌──────────────▼──────────────────┐
│   Gemini 2.5 Flash (Single AI)  │
│  - Multilingual (EN/TE)         │
│  - Google Search grounding      │
│  - Structured output            │
│  - Intent + entity extraction   │
│  - Itinerary + waypoints        │
│  - Personalization              │
└─────────────────────────────────┘
```

## Features

| Feature | Description |
|---------|-------------|
| **Multilingual** | English & Telugu (script + transliteration) |
| **Multimodal** | Image upload ("What is this place?"), Voice I/O |
| **Structured Output** | Every response includes intent, entities, waypoints |
| **Route Maps** | Full driving path from start to end of trip |
| **Personalization** | Learns interests, budget, travel style across turns |
| **Grounded Search** | Real-time hotel prices, weather, events via Google Search |
| **Booking Flow** | Step-by-step modal with trip summary |

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `GEMINI_API_KEY not configured` | Set the key in `.env` |
| Map shows gray/blank | Check `GOOGLE_MAPS_API_KEY` and enable Directions API |
| `Cannot find module 'express'` | Run `npm install` |
| Telugu voice not working | Browser must support `te-IN` locale |
| Port 3000 in use | Change `PORT` in `.env` |

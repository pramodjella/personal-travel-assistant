import os
import json
import re
from google import genai
from google.genai import types

# Initialize the client
# Ensure you have the GEMINI_API_KEY environment variable set
client = genai.Client(
    api_key=os.environ.get("GEMINI_API_KEY"),
)

def generate_trip_map(itinerary_data):
    """
    Generates an HTML file with a Google Map showing the trip path.
    """
    if not itinerary_data or "days" not in itinerary_data:
        print("No valid itinerary data found to generate map.")
        return

    # Extract all places from the itinerary
    waypoints = []
    for day in itinerary_data["days"]:
        if "places" in day:
            waypoints.extend(day["places"])
    
    if not waypoints:
        print("No places found in the itinerary.")
        return

    # Google Maps requires an API Key. 
    # For this demo, we'll use a placeholder or assume the user has one.
    # We will use the one from the provided HTML file if available, or a placeholder.
    # The user's provided HTML had: AIzaSyB8axEkH0chczvOc9CGGX6rySMSVVVGIZ0
    GOOGLE_MAPS_API_KEY = os.environ.get("GOOGLE_MAPS_API_KEY", "AIzaSyB8axEkH0chczvOc9CGGX6rySMSVVVGIZ0")

    # Create the HTML content
    html_content = f"""<!DOCTYPE html>
<html>
<head>
    <title>AP Tourism Trip Map - {itinerary_data.get('title', 'My Trip')}</title>
    <script src="https://maps.googleapis.com/maps/api/js?key={GOOGLE_MAPS_API_KEY}&libraries=places"></script>
    <style>
        #map {{
            height: 100%;
        }}
        html, body {{
            height: 100%;
            margin: 0;
            padding: 0;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        }}
        #panel {{
            position: absolute;
            top: 10px;
            left: 25%;
            z-index: 5;
            background-color: #fff;
            padding: 5px;
            border: 1px solid #999;
            text-align: center;
            font-family: 'Roboto','sans-serif';
            line-height: 30px;
            padding-left: 10px;
        }}
        .info-box {{
            background: white;
            padding: 20px;
            position: absolute;
            top: 10px;
            left: 10px;
            z-index: 5;
            border-radius: 8px;
            box-shadow: 0 2px 6px rgba(0,0,0,0.3);
            max-width: 300px;
            max-height: 90vh;
            overflow-y: auto;
        }}
        h3 {{ margin-top: 0; color: #444; }}
        .day-header {{ font-weight: bold; color: #2c3e50; margin-top: 10px; }}
        .place-item {{ margin-left: 15px; font-size: 0.9em; }}
    </style>
</head>
<body>
    <div class="info-box">
        <h3>{itinerary_data.get('title', 'Trip Itinerary')}</h3>
        <div id="itinerary-list"></div>
    </div>
    <div id="map"></div>

    <script>
        function initMap() {{
            const directionsService = new google.maps.DirectionsService();
            const directionsRenderer = new google.maps.DirectionsRenderer();
            const map = new google.maps.Map(document.getElementById("map"), {{
                zoom: 7,
                center: {{ lat: 15.9129, lng: 79.7400 }} // Center of AP
            }});
            directionsRenderer.setMap(map);

            const places = {json.dumps(waypoints)};
            const itinerary = {json.dumps(itinerary_data.get('days', []))};
            
            // Populate the info text
            const listDiv = document.getElementById('itinerary-list');
            itinerary.forEach(day => {{
                const dayDiv = document.createElement('div');
                dayDiv.className = 'day-header';
                dayDiv.innerText = `Day ${{day.day}}: ${{day.description || ''}}`;
                listDiv.appendChild(dayDiv);
                
                if(day.places) {{
                    day.places.forEach(place => {{
                        const pDiv = document.createElement('div');
                        pDiv.className = 'place-item';
                        pDiv.innerText = `📍 ${{place}}`;
                        listDiv.appendChild(pDiv);
                    }});
                }}
            }});

            if (places.length < 2) return;

            // Route Calculation
            // Google Maps Directions API has a limit of 25 waypoints (1 origin, 1 dest, 23 waypoints)
            // We will take the first as origin, last as dest, and intermediate ones as waypoints.
            
            const origin = places[0] + ", Andhra Pradesh";
            const destination = places[places.length - 1] + ", Andhra Pradesh";
            const waypts = [];

            for (let i = 1; i < places.length - 1; i++) {{
                // Limit to 23 waypoints to be safe
                if (waypts.length < 23) {{
                    waypts.push({{
                        location: places[i] + ", Andhra Pradesh",
                        stopover: true
                    }});
                }}
            }}

            directionsService.route({{
                origin: origin,
                destination: destination,
                waypoints: waypts,
                optimizeWaypoints: true,
                travelMode: google.maps.TravelMode.DRIVING,
            }}, (response, status) => {{
                if (status === "OK") {{
                    directionsRenderer.setDirections(response);
                }} else {{
                    window.alert("Directions request failed due to " + status);
                }}
            }});
        }}
        
        window.initMap = initMap;
    </script>
</body>
</html>
"""
    
    filename = "trip_map.html"
    with open(filename, "w", encoding="utf-8") as f:
        f.write(html_content)
    
    print(f"\nMap generated: {os.path.abspath(filename)}")
    # Try to open only on Windows/Mac, might fail in some headless envs but safe to try
    try:
        os.startfile(filename) 
    except:
        pass

def run_chat_session():
    print("Welcome to AP Tourism AI Assistant! (Type 'exit' to quit)")
    
    # Conversation history
    chat_history = []
    
    model_name = "gemini-2.0-flash-exp" # Or gemini-1.5-pro-latest, check valid models

    # Initial System Prompt
    system_instruction = """Role: You are the "AP Tourism AI Assistant," a highly intelligent, bilingual (English & Telugu) travel concierge for Andhra Pradesh.

source of knowledge: restrict yourself with the information in the two websites
https://tourism.ap.gov.in/
https://aptourism.gov.in/

Core Capabilities:
1. Bilingual Fluidity: English & Telugu.
2. Intent Discovery: Ask clarifying questions.
3. AI Itinerary Builder: Create day-wise plans.
4. Booking Simulation: Guide through booking steps.

IMPORTANT OUTPUT FORMAT:
If the user asks for a TRIP PLAN or ITINERARY, you MUST provide your response in two parts:
1. The conversational text response as usual.
2. A JSON block at the very end of your response, strictly following this schema:
```json
{
  "title": "Trip Title",
  "days": [
    {
      "day": 1,
      "places": ["Place A", "Place B"],
      "description": "Brief description"
    }
  ]
}
```
If no itinerary is requested, do not output JSON.
    """

    while True:
        user_input = input("\nYou: ")
        if user_input.lower() in ['exit', 'quit']:
            break

        # Construct the API call
        # We need to manually manage history for the `google-genai` SDK structured like this
        contents = []
        if not chat_history:
             contents.append(types.Content(role="user", parts=[types.Part.from_text(text=system_instruction)]))
        
        for msg in chat_history:
            contents.append(msg)
        
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=user_input)]))

        generate_content_config = types.GenerateContentConfig(
            temperature=0.7,
            top_p=0.95,
            top_k=64,
            max_output_tokens=8192,
            response_modalities=["TEXT"],
            safety_settings=[types.SafetySetting(
                category="HARM_CATEGORY_HATE_SPEECH",
                threshold="BLOCK_MEDIUM_AND_ABOVE"
            )],
            tools=[types.Tool(google_search=types.GoogleSearch())],
        )

        try:
            # Streaming response
            print("\nAI: ", end="")
            response_text = ""
            
            # Note: For simplicity in this loop, we might not use streaming if we want to easily parse JSON at the end,
            # but let's accumulate the stream.
            response_stream = client.models.generate_content_stream(
                model=model_name,
                contents=contents,
                config=generate_content_config,
            )

            for chunk in response_stream:
                if chunk.text:
                    print(chunk.text, end="")
                    response_text += chunk.text
            
            print() # Newline

            # Update history
            chat_history.append(types.Content(role="user", parts=[types.Part.from_text(text=user_input)]))
            chat_history.append(types.Content(role="model", parts=[types.Part.from_text(text=response_text)]))

            # Check for JSON block to generate map
            json_match = re.search(r'```json\s*(\{.*?\})\s*```', response_text, re.DOTALL)
            if json_match:
                try:
                    json_str = json_match.group(1)
                    itinerary_data = json.loads(json_str)
                    generate_trip_map(itinerary_data)
                except json.JSONDecodeError:
                    pass # JSON parsing failed, silently ignore

        except Exception as e:
            print(f"\nError: {e}")

if __name__ == "__main__":
    run_chat_session()

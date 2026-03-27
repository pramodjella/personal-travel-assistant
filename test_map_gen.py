import json
import os

# Test data mocking the AI's JSON output
test_itinerary = {
  "title": "Vizag to Araku Adventure",
  "days": [
    {
      "day": 1,
      "places": ["Visakhapatnam", "Rushikonda Beach", "Kailasagiri"],
      "description": "City tour"
    },
    {
       "day": 2,
       "places": ["Borra Caves", "Araku Valley", "Padmapuram Gardens"],
       "description": "Journey to the hills"
    }
  ]
}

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

    # Use a dummy key for testing file generation
    GOOGLE_MAPS_API_KEY = "TEST_KEY_12345"

    # Create the HTML content
    html_content = f"""<!DOCTYPE html>
<html>
<head>
    <title>AP Tourism Trip Map - {itinerary_data.get('title', 'My Trip')}</title>
    <script src="https://maps.googleapis.com/maps/api/js?key={GOOGLE_MAPS_API_KEY}&libraries=places"></script>
    <style>
        #map {{ height: 100%; }}
        html, body {{ height: 100%; margin: 0; padding: 0; }}
    </style>
</head>
<body>
    <div id="map"></div>
    <script>
        const places = {json.dumps(waypoints)};
        console.log("Waypoints loaded:", places);
    </script>
</body>
</html>
"""
    
    filename = "test_trip_map.html"
    with open(filename, "w", encoding="utf-8") as f:
        f.write(html_content)
    
    print(f"Map test file generated: {os.path.abspath(filename)}")

if __name__ == "__main__":
    generate_trip_map(test_itinerary)

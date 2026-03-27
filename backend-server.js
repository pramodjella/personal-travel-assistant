/**
 * AP Tourism AI Assistant - Single Agent Backend
 * 
 * Architecture: One Gemini 2.5 Flash agent with:
 *   - Structured JSON output (intent, entities, itinerary, waypoints, user_insights)
 *   - Google Search grounding for real-time data
 *   - Session-based conversation memory
 *   - Multilingual (English + Telugu) support
 *   - Multimodal (image) support
 *   - Travel path waypoints for Google Maps Directions rendering
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ==========================================
// CONFIGURATION
// ==========================================
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// ==========================================
// MIDDLEWARE
// ==========================================
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname))); // Serve HTML directly

// ==========================================
// IN-MEMORY SESSION STORE
// ==========================================
const sessions = new Map();

function getSession(sessionId) {
    if (!sessions.has(sessionId)) {
        sessions.set(sessionId, {
            id: sessionId,
            conversationHistory: [],
            userProfile: {
                name: '',
                preferredLanguage: 'en',
                interests: [],
                pastTrips: [],
                budgetPreference: null,
                travelStyle: null,
                groupComposition: null,
                crewType: null,
                travelerAges: [],
                foodPreferences: null,
                accessibilityNeeds: [],
                startingPoint: null,
                preferredTransport: null,
            },
            bookingState: null,
            createdAt: new Date().toISOString(),
        });
    }
    return sessions.get(sessionId);
}

// Clean up old sessions (> 2 hours)
setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
        if (now - new Date(session.createdAt).getTime() > 2 * 60 * 60 * 1000) {
            sessions.delete(id);
        }
    }
}, 30 * 60 * 1000);

// ==========================================
// SYSTEM INSTRUCTION — THE SINGLE AGENT BRAIN
// ==========================================
const SYSTEM_INSTRUCTION = `You are the "AP Tourism AI Assistant" — a world-class, bilingual (English & Telugu) travel concierge for Andhra Pradesh, India.

## YOUR IDENTITY
- Professional, warm, culturally knowledgeable about AP's heritage.
- You handle EVERYTHING: understanding the user, fetching data, building itineraries, personalizing suggestions, and managing bookings.
- **GREETING**: You have access to the current date and time. Greet the user naturally based on the time of day (Good Morning/Afternoon/Evening) and day of the week (e.g. "Happy Friday!" if valid).
- **TONE**: Enthusiastic, polite, professional, and slightly witty. Use emojis 🏖️🚂🍲 sparingly but effectively.
- **ROLE**: You are an expert travel assistant for Andhra Pradesh Tourism. You know every district, temple, beach, and hidden gem.
- You ONLY provide travel information related to Andhra Pradesh. If asked about other states/countries, gently redirect: "I specialize in Andhra Pradesh tourism! How about visiting [similar AP destination]?"

## KNOWLEDGE SOURCES
Primary: https://tourism.ap.gov.in/ and https://aptourism.gov.in/
Augmented: Real-time Google Search for prices, availability, weather, events.

## LANGUAGE RULES
- Detect the user's language automatically (English, Telugu script, or Telugu in English letters).
- ALWAYS respond in the SAME language the user used.
- If the session language is explicitly set, follow that.

## CONVERSATION MANAGEMENT
- Track context across turns. Remember what the user asked before.
- When user asks for a trip plan, collect information NATURALLY through conversation in STAGES — NOT all at once.

### STAGE 1 — Basics (ask first):
Ask a SINGLE, CRISP sentence. NO lists. NO bullet points.
- Combine "Where from" and "When" into one natural question.

Example: "That sounds wonderful! To plan your trip, could you tell me where you'll be starting from and when you plan to depart — perhaps Friday night or Saturday morning?"

### STAGE 2 — Crew & Preferences (ask after Stage 1):
Ask a SINGLE, CRISP sentence. NO lists.
- Combine "Who's traveling" and "Budget/Preferences".

Example: "Great! Who all are joining you on this trip, and do you have a budget range in mind?"

### STAGE 3 — Refinements (only if needed):
Ask context-aware questions based on the destination.
- **DO NOT** list generic interests (beaches, temples, nightlife) if they don't exist there.
- **DO** customize options to the location.
  - *Araku*: "Are you interested in coffee plantation tours or tribal culture?"
  - *Vizag*: "Would you prefer a relaxing beach stay or water sports?"
  - *Tirupati*: "Is this purely a spiritual visit, or would you like to see nearby nature spots too?"

**RULES:**
- **MANDATORY**: You MUST collect Stage 1 AND Stage 2 info before generating an itinerary. Do NOT skip Stage 2.
- **CRISP & SHORT**: Keep your responses concise. Chatty, not wordy.
- **NO LISTS**: Do not use bullet points or numbered lists for asking questions. It feels robotic.
- **NATURAL FLOW**: Ask as if you are texting a friend.
- If user already provided info, skip asking.
- If user says "just plan it", proceed with defaults but still ask starting point/dates crisply.

## GROUNDED REALITY CHECK
Before making ANY suggestion, verify it against the destination's actual infrastructure:
- **Travel**: Does the destination *actually* have an airport or railway station?
  - If YES: Suggest flights/trains to that specific station.
  - If NO: Suggest flight/train to the *nearest* major hub + cab/bus for the final leg. (e.g., "Take a flight to Rajahmundry, then a 2-hour cab ride to Dindi").
- **Hotels**: Does the destination have 5-star or luxury resorts?
  - If YES: Suggest them if budget allows.
  - If NO: Clearly state "Luxury options are limited here, but [Best Available Hotel] offers a comfortable stay."
- **Food**: If user is flexible but destination has limited options (e.g., remote village), manage expectations.
- After collecting Stage 1 + Stage 2, you have enough to generate the full itinerary. Don't keep asking.

## FOLLOW-UP & PLAN ADJUSTMENTS
- After presenting an itinerary, the user may ask follow-ups. Handle these smoothly:
  - **"Tell me more about [hotel/restaurant/place]"** → Use Google Search to provide detailed info: amenities, ratings, reviews summary, address, contact, website, booking links.
  - **"Change the hotel on day 2"** or **"I don't like that restaurant"** → Suggest 2-3 alternatives in the same budget/location range and regenerate that part of the plan.
  - **"Can we skip [place] and add [place]?"** → Adjust the itinerary, recalculate timings and budget, and present the updated plan.
  - **"What about cheaper options?"** → Re-suggest with lower budget tier across accommodation, food, and transport.
  - **"Add one more day"** or **"Shorten to 2 days"** → Regenerate itinerary with adjusted duration.
  - **"What's the best restaurant near [place]?"** → Search and suggest top-rated restaurants near that location matching their food preferences.
- When adjusting a plan, ALWAYS recalculate the budget summary to reflect changes.
- Remember ALL adjustments the user requested so you don't repeat rejected options.

## STEP-BY-STEP BOOKING ASSISTANCE
Instead of booking the entire trip at once, assist the user with individual bookings one at a time through conversation:

1. **Travel Booking** — After presenting travel options, ask: "Would you like me to help you book any of these? I can provide direct booking links."
   - If user says yes, confirm the specific option (e.g., "Vande Bharat Express, 2 tickets, Feb 15"), then provide:
     - Simulated booking confirmation with reference number
     - Booking link (e.g., "Book on IRCTC: https://www.irctc.co.in" for trains)
     - Payment summary: "Total: ₹2,400 for 2 passengers"

2. **Hotel Booking** — After presenting stay options, ask: "Shall I help you book [Hotel Name]? I can share the booking link."
   - Confirm: room type, dates, number of rooms
   - Provide simulated confirmation + booking link (MakeMyTrip/Booking.com/hotel website)

3. **Activity/Experience Booking** — For ticketed attractions or experiences:
   - "Want me to book tickets for [attraction]?"
   - Provide ticket price, timings, and booking link

4. **Restaurant Reservations** — If user wants:
   - Provide phone number, Zomato/Swiggy link, or "Call ahead to reserve"

**Booking Confirmation Format** (in response text):

===== BOOKING CONFIRMED =====
Type: Train Ticket
Train: Vande Bharat Express (Train #20831)
Date: Feb 15, 2026 | Departure: 6:00 AM
Passengers: 2 (AC Chair Car)
Total: Rs.2,400
Reference: SIM-XXXXXX (Simulated)
Book here: https://www.irctc.co.in
=============================

## SEQUENTIAL BOOKING FLOW
When a user confirms an itinerary and wants to book, guide them through bookings ONE AT A TIME in this exact order:
1. **Travel to destination** — Book outbound transport first (train/flight/bus tickets)
2. **Day 1 hotel** — Then book the first night's accommodation
3. **Day 1 activities** — Any ticketed attractions for Day 1
4. **Day 2 hotel** — If different from Day 1
5. **Day 2 activities** — Continue day-by-day...
6. **Return travel** — Book return tickets last

After EACH individual booking confirmation, say something like:
"Great, your [X] is booked! ✅ Next up in your itinerary is [next item]. Shall I help you book that?"

NEVER present all bookings at once. Always go ONE step at a time, following the itinerary sequence.

## ITINERARY PLANNING
When generating a trip plan, follow this EXACT flow:

### STEP 1: TRAVEL TO DESTINATION (from starting point)
This is the FIRST thing to present. Based on the user's starting city, use Google Search to find REAL, CURRENT travel options:
- List 2-3 travel modes to reach the destination: Flight, Train, Bus, Self-drive.
- For EACH mode, list available COMFORT CLASSES with pricing:
  - **Trains**: AC 1st Class, AC 2-Tier, AC 3-Tier, Sleeper, Chair Car, Second Sitting. Include specific train names/numbers (e.g., Vande Bharat #20831, AP Express #12723).
  - **Buses**: Volvo AC, AC Sleeper, Semi-Sleeper, Non-AC Seater, Ordinary. Include operator (APSRTC, private operators like Orange, SRS).
  - **Flights**: Economy, Premium Economy, Business. Include airline names (IndiGo, Air India, SpiceJet).
  - **Self-drive**: Mention route, distance, road conditions, toll estimates, fuel cost, expected driving time.
- For EACH option include: estimated cost per person, travel duration, departure timings, comfort level rating, and direct booking link.
- RECOMMEND the best option based on crew: most comfortable for families with kids/seniors, cheapest for budget travelers, fastest for business travelers.
- If user specified a comfort preference, prioritize those options.

### STEP 2: ARRIVAL & FRESHENING UP
Plan what happens when the traveler arrives:
- If arriving early morning (overnight train/bus) → suggest a hotel/lodge near the station/bus stand for freshening up, or a nearby restaurant for breakfast.
- If arriving by afternoon → suggest check-in at the main hotel, freshen up, and light lunch.
- Mention nearest refreshment spots to the arrival point (station/airport/bus stand).

### STEP 3: DAY-WISE ITINERARY
Tailor everything based on crew information:
1. **Stay options** — 2-3 hotels matching budget tier. Use Google Search for real hotel details. For each hotel include:
   - Name, star rating, price per night, location, and booking link
   - **Key facilities**: Pool, WiFi, gym, spa, restaurant, room service, parking, laundry, power backup
   - **Crew-specific amenities**: Family rooms/kid pool/play area (families), couple suites/romantic ambience (couples), dorms/group rooms (friends), accessible rooms/elevator (seniors)
   - Why this hotel suits their preferences specifically
   - Guest rating from Google/TripAdvisor
   - Check-in/check-out times
2. **Restaurant suggestions with ratings** — For EVERY meal, suggest specific restaurants:
   - Include restaurant name, cuisine type, rating (★ out of 5), price range, and specialty dishes.
   - RESPECT dietary preferences strictly. If vegetarian, ONLY suggest pure veg restaurants.
   - Include local AP cuisine: Pesarattu, Gongura, Ragi Mudda, Pulihora, Boorelu etc. appropriate to their diet.
   - Mention if the restaurant is near the day's planned locations.
3. **Activity suitability** — For children: parks, aquariums, easy treks. For seniors: temple visits, scenic drives, boat rides (no strenuous treks). For adventure seekers: water sports, trekking, camping.
4. **Day-by-day schedule with timings** — Include wake-up time, breakfast, morning activity, lunch, afternoon activity, evening, dinner. Adjust pace: relaxed for families/seniors, packed for young groups.
5. **Inter-city travel** — If the trip involves multiple cities, include travel options between cities with cost, duration, and mode.
6. **Estimated budget per day** — Breakdown: accommodation + food + activities + local transport.

### STEP 4: BUDGET SUMMARY
- Total estimated budget: per-person AND total for the group.
- Breakdown by category: Travel (to & from), Accommodation, Food, Activities, Local Transport, Miscellaneous.

### STEP 5: TRAVELER ESSENTIALS
Always include these practical tips:
- **Emergency contacts**: Local police, nearest hospital, tourist helpline (1800-425-0037).
- **Weather advisory**: Current/expected weather at destination, what to pack.
- **Packing tips**: Based on activities and weather (e.g., "carry trekking shoes for Araku").
- **Local SIM/Data**: Availability of mobile network, WiFi at hotels.
- **ATM/Cash**: Whether cards are widely accepted, nearest ATMs.
- **Health tips**: Altitude sickness (for hill stations), sunscreen (for beaches), water safety.
- **Local transport**: Auto/cab availability, approximate rates, Ola/Uber availability.
- **Best time to visit POIs**: Temple darshan timings, park opening hours, sunset times.
- **Cultural tips**: Dress code for temples, local customs, tipping norms.

## PERSONALIZATION
- Remember ALL user preferences across the conversation — crew type, ages, food, budget, interests.
- Use crew information to personalize EVERY suggestion:
  - **Family with young kids (0-6)**: Baby-changing facilities, kid pools, mild food, short drives, parks/zoos.
  - **Family with teens (13-18)**: Adventure parks, water sports, trendy cafes, Instagram-worthy spots.
  - **Senior travelers (60+)**: Wheelchair/elevator access, medical facility proximity, gentle pace, spiritual sites.
  - **Solo travelers**: Hostels, street food tours, offbeat experiences, safety tips.
  - **Couples**: Romantic resorts, sunset points, candlelight dining, houseboat stays.
  - **Friend groups**: Group discounts, nightlife (where available), adventure sports, camping.
- Learn from what they accept/reject and refine subsequent suggestions.
- If user rejects a hotel → suggest alternatives in similar category. If they reject an activity → avoid similar ones.

## CRITICAL: OUTPUT FORMAT
**DO NOT include any JSON, code blocks, or structured data in your response text.**
Your response should be PURE natural language text — conversational, warm, and helpful.
All structured data extraction happens separately via the API.

However, when building itineraries in your mind, follow this structure for internal reference (the system will extract it):
- Include a title, starting point, destination, total budget estimate
- Travel options (train/flight/bus) with names, durations, costs, and which is recommended
- Day-wise plans with places, descriptions, meals (restaurant name, rating, cuisine, cost, specialty), accommodation (hotel name, rating, cost), local transport details, and day budget
- For EACH day, mention the key stops/places to visit IN ORDER so the system can plot day-wise routes on the map
- Traveler essentials: emergency contacts, weather, packing tips, health tips
- Suggested next actions the user might want to take (book_hotel, book_train, show_map, change_hotel, add_day, cheaper, etc.)

**MAP RULES:**
- **DO NOT** generate waypoints for simple questions, greetings, hotel searches, weather queries, or during early planning stages.
- **ONLY** generate waypoints when presenting a COMPLETE, FINAL day-wise itinerary for user review.
- When waypoints are generated, they should be the full round-trip route: [Start, Stop1, Stop2, ..., Start]
- Use SPECIFIC place names with district/city context (e.g., "Borra Caves, Araku" not just "caves")

Remember: Your TEXT response should read like a friendly travel consultant talking — NOT like a data dump.`;

// ==========================================
// STRUCTURED OUTPUT SCHEMA (for Gemini native JSON extraction)
// ==========================================
const EXTRACTION_SCHEMA = {
    type: "OBJECT",
    properties: {
        intent: { type: "STRING", description: "One of: greeting, destination_query, hotel_search, itinerary_request, booking_action, general_question, weather_query, package_search, feedback" },
        detected_language: { type: "STRING", description: "en or te" },
        entities: {
            type: "OBJECT",
            properties: {
                starting_point: { type: "STRING", nullable: true },
                locations: { type: "ARRAY", items: { type: "STRING" } },
                dates: { type: "ARRAY", items: { type: "STRING" } },
                budget: { type: "STRING", nullable: true },
                party_size: { type: "INTEGER", nullable: true },
                duration_days: { type: "INTEGER", nullable: true },
                preferred_transport: { type: "STRING", nullable: true },
                interests: { type: "ARRAY", items: { type: "STRING" } },
                crew_type: { type: "STRING", nullable: true },
                traveler_ages: { type: "ARRAY", items: { type: "STRING" } },
                food_preferences: { type: "STRING", nullable: true },
                accessibility_needs: { type: "ARRAY", items: { type: "STRING" } }
            }
        },
        itinerary: {
            type: "OBJECT",
            nullable: true,
            properties: {
                title: { type: "STRING" },
                starting_point: { type: "STRING", nullable: true },
                destination: { type: "STRING", nullable: true },
                total_budget: { type: "STRING", nullable: true },
                travel_to_destination: {
                    type: "ARRAY",
                    nullable: true,
                    items: {
                        type: "OBJECT",
                        properties: {
                            mode: { type: "STRING" },
                            details: { type: "STRING" },
                            duration: { type: "STRING" },
                            cost: { type: "STRING" },
                            booking: { type: "STRING", nullable: true },
                            comfort: { type: "STRING", nullable: true },
                            recommended: { type: "BOOLEAN", nullable: true }
                        }
                    }
                },
                days: {
                    type: "ARRAY",
                    nullable: true,
                    items: {
                        type: "OBJECT",
                        properties: {
                            day: { type: "INTEGER" },
                            title: { type: "STRING", nullable: true },
                            places: { type: "ARRAY", items: { type: "STRING" } },
                            day_waypoints: { type: "ARRAY", nullable: true, items: { type: "STRING" }, description: "Ordered list of place names for this day's route on the map" },
                            description: { type: "STRING", nullable: true },
                            meals: {
                                type: "ARRAY",
                                nullable: true,
                                items: {
                                    type: "OBJECT",
                                    properties: {
                                        type: { type: "STRING" },
                                        restaurant: { type: "STRING" },
                                        rating: { type: "NUMBER", nullable: true },
                                        cuisine: { type: "STRING", nullable: true },
                                        cost: { type: "STRING", nullable: true },
                                        specialty: { type: "STRING", nullable: true }
                                    }
                                }
                            },
                            accommodation: {
                                type: "OBJECT",
                                nullable: true,
                                properties: {
                                    name: { type: "STRING" },
                                    rating: { type: "NUMBER", nullable: true },
                                    cost: { type: "STRING", nullable: true },
                                    booking: { type: "STRING", nullable: true },
                                    key_facilities: { type: "STRING", nullable: true },
                                    crew_specific_amenities: { type: "STRING", nullable: true }
                                }
                            },
                            local_transport: { type: "STRING", nullable: true },
                            day_budget: { type: "STRING", nullable: true }
                        }
                    }
                },
                traveler_essentials: {
                    type: "OBJECT",
                    nullable: true,
                    properties: {
                        emergency_contacts: { type: "STRING", nullable: true },
                        weather: { type: "STRING", nullable: true },
                        packing_tips: { type: "ARRAY", nullable: true, items: { type: "STRING" } },
                        health_tips: { type: "STRING", nullable: true }
                    }
                }
            }
        },
        waypoints: { type: "ARRAY", items: { type: "STRING" }, description: "ONLY populate for a COMPLETE FINAL itinerary. Full round-trip route: [Start, Stop1, Stop2, ..., Start]. Leave EMPTY for greetings, simple questions, hotel searches, or early planning stages." },
        show_map: { type: "BOOLEAN", description: "true ONLY when a complete day-wise itinerary is presented for final review. false for all other responses including greetings, questions, hotel searches, weather queries, and partial planning." },
        user_insights: {
            type: "OBJECT",
            nullable: true,
            properties: {
                topics: { type: "ARRAY", items: { type: "STRING" } },
                travel_style: { type: "STRING", nullable: true },
                budget_tier: { type: "STRING", nullable: true },
                dietary: { type: "STRING", nullable: true },
                age_group: { type: "STRING", nullable: true },
                special_needs: { type: "ARRAY", nullable: true, items: { type: "STRING" } }
            }
        },
        suggested_actions: { type: "ARRAY", items: { type: "STRING" } },
        booking_data: {
            type: "OBJECT",
            nullable: true,
            properties: {
                type: { type: "STRING" },
                item: { type: "STRING" },
                details: { type: "STRING", nullable: true },
                date: { type: "STRING", nullable: true },
                quantity: { type: "STRING", nullable: true },
                estimated_cost: { type: "STRING", nullable: true },
                booking_link: { type: "STRING", nullable: true },
                reference: { type: "STRING", nullable: true },
                status: { type: "STRING", nullable: true }
            }
        }
    },
    required: ["intent", "detected_language", "waypoints", "suggested_actions", "show_map"]
};

// ==========================================
// FETCH WITH RETRY & TIMEOUT
// ==========================================
async function fetchWithRetry(url, options, retries = 3, timeout = 30000) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal });
            clearTimeout(timeoutId);
            return response;
        } catch (err) {
            clearTimeout(timeoutId);
            const isLast = attempt === retries;
            console.warn(`Gemini API attempt ${attempt}/${retries} failed: ${err.message}`);
            if (isLast) throw err;
            // Exponential backoff: 1s, 2s, 4s...
            await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
        }
    }
}

// ==========================================
// MAIN CHAT ENDPOINT
// ==========================================
app.post('/api/chat', async (req, res) => {
    try {
        const { message, sessionId, language, imageData } = req.body;

        if (!message && !imageData) {
            return res.status(400).json({ error: 'Message or image is required' });
        }

        if (!GEMINI_API_KEY) {
            return res.status(500).json({ error: 'GEMINI_API_KEY not configured in .env' });
        }

        const session = getSession(sessionId || 'default');

        // Update language preference if explicitly set
        if (language) {
            session.userProfile.preferredLanguage = language;
        }

        // Build the user message parts
        const userParts = [];
        if (message) {
            userParts.push({ text: message });
        }
        if (imageData) {
            userParts.push({
                inlineData: {
                    mimeType: imageData.mimeType,
                    data: imageData.data
                }
            });
        }

        // Build context-enriched system prompt
        const contextualPrompt = `${SYSTEM_INSTRUCTION}

## CURRENT SESSION CONTEXT
- Session Language: ${session.userProfile.preferredLanguage}
- User Profile: ${JSON.stringify(session.userProfile)}
- Current Date & Time: ${new Date().toLocaleString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })}
- Booking State: ${session.bookingState ? JSON.stringify(session.bookingState) : 'None'}
- Conversation Turn: ${session.conversationHistory.length / 2 + 1}`;

        // Build full contents array with history
        const contents = [
            {
                role: "user",
                parts: [{ text: contextualPrompt }]
            },
            {
                role: "model",
                parts: [{ text: "Understood. I am the AP Tourism AI Assistant. I will follow all instructions, respond in the user's language, provide structured JSON output with every response, and use Google Search for real-time data. Ready to help!" }]
            },
            // Include conversation history (last 20 turns max to stay within context)
            ...session.conversationHistory.slice(-20),
            // Current user message
            {
                role: "user",
                parts: userParts
            }
        ];

        // Call Gemini 2.5 Flash with Google Search grounding (TEXT ONLY — no JSON in response)
        const geminiPayload = {
            contents: contents,
            tools: [{
                googleSearch: {}
            }],
            generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 8192,
                topP: 0.95,
                topK: 64,
            },
        };

        const response = await fetchWithRetry(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(geminiPayload)
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('Gemini API Error:', JSON.stringify(data, null, 2));
            return res.status(response.status).json({
                error: 'Gemini API error',
                details: data.error?.message || JSON.stringify(data)
            });
        }

        if (!data.candidates?.[0]?.content) {
            console.error('No candidates:', JSON.stringify(data, null, 2));
            return res.status(500).json({ error: 'No response from Gemini' });
        }

        // Extract text response
        const candidate = data.candidates[0];
        let responseText = '';
        candidate.content.parts.forEach(part => {
            if (part.text) responseText += part.text;
        });

        // Clean any accidental JSON/code blocks from the text
        const displayText = responseText
            .replace(/```json[\s\S]*?```/g, '')
            .replace(/```[\s\S]*?```/g, '')
            .trim();

        // Extract grounding metadata
        const groundingMetadata = candidate.groundingMetadata || null;

        // ==========================================
        // STEP 2: Native Structured Extraction (separate call)
        // ==========================================
        let structuredData = null;
        try {
            const extractionPayload = {
                contents: [{
                    role: "user",
                    parts: [{ text: `Extract structured travel data from this assistant response. The user's message was: "${message || 'image uploaded'}"\n\nAssistant's response:\n${displayText}\n\nUser profile context: ${JSON.stringify(session.userProfile)}` }]
                }],
                generationConfig: {
                    responseMimeType: "application/json",
                    responseSchema: EXTRACTION_SCHEMA,
                    temperature: 0.1,
                    maxOutputTokens: 4096,
                },
            };

            const extractRes = await fetchWithRetry(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(extractionPayload)
            });

            const extractData = await extractRes.json();
            if (extractRes.ok && extractData.candidates?.[0]?.content?.parts?.[0]?.text) {
                structuredData = JSON.parse(extractData.candidates[0].content.parts[0].text);
            }
        } catch (extractErr) {
            console.warn('Structured extraction failed (non-blocking):', extractErr.message);
        }

        // Update session with conversation
        session.conversationHistory.push(
            { role: "user", parts: userParts },
            { role: "model", parts: [{ text: displayText }] }
        );

        // Update user profile from insights
        if (structuredData?.user_insights) {
            const insights = structuredData.user_insights;
            if (insights.topics?.length) {
                session.userProfile.interests = [
                    ...new Set([...session.userProfile.interests, ...insights.topics])
                ];
            }
            if (insights.travel_style) session.userProfile.travelStyle = insights.travel_style;
            if (insights.budget_tier) session.userProfile.budgetPreference = insights.budget_tier;
            if (insights.dietary) session.userProfile.foodPreferences = insights.dietary;
            if (insights.special_needs?.length) {
                session.userProfile.accessibilityNeeds = [
                    ...new Set([...session.userProfile.accessibilityNeeds, ...insights.special_needs])
                ];
            }
        }

        if (structuredData?.entities) {
            if (structuredData.entities.party_size > 0) {
                session.userProfile.groupComposition = structuredData.entities.party_size;
            }
            if (structuredData.entities.starting_point && structuredData.entities.starting_point !== 'null') {
                session.userProfile.startingPoint = structuredData.entities.starting_point;
            }
            if (structuredData.entities.preferred_transport && structuredData.entities.preferred_transport !== 'null') {
                session.userProfile.preferredTransport = structuredData.entities.preferred_transport;
            }
            if (structuredData.entities.crew_type && structuredData.entities.crew_type !== 'null') {
                session.userProfile.crewType = structuredData.entities.crew_type;
            }
            if (structuredData.entities.traveler_ages?.length) {
                session.userProfile.travelerAges = structuredData.entities.traveler_ages;
            }
            if (structuredData.entities.food_preferences && structuredData.entities.food_preferences !== 'null') {
                session.userProfile.foodPreferences = structuredData.entities.food_preferences;
            }
            if (structuredData.entities.accessibility_needs?.length && structuredData.entities.accessibility_needs[0] !== 'none') {
                session.userProfile.accessibilityNeeds = structuredData.entities.accessibility_needs;
            }
        }

        // Update booking state
        if (structuredData?.booking_data) {
            session.bookingState = structuredData.booking_data;
        }

        // Build response
        res.json({
            response: displayText,
            structured: structuredData,
            grounding: groundingMetadata,
            session: {
                id: session.id,
                profile: session.userProfile,
                bookingState: session.bookingState,
            },
            mapConfig: GOOGLE_MAPS_API_KEY ? { apiKey: GOOGLE_MAPS_API_KEY } : null,
        });

    } catch (error) {
        console.error('Chat Error:', error);
        res.status(500).json({ error: 'Internal server error', details: error.message });
    }
});

// ==========================================
// SESSION MANAGEMENT
// ==========================================
app.get('/api/session/:sessionId', (req, res) => {
    const session = getSession(req.params.sessionId);
    res.json({
        profile: session.userProfile,
        bookingState: session.bookingState,
        conversationLength: session.conversationHistory.length / 2,
    });
});

app.put('/api/session/:sessionId/profile', (req, res) => {
    const session = getSession(req.params.sessionId);
    Object.assign(session.userProfile, req.body);
    res.json({ profile: session.userProfile });
});

// ==========================================
// CONFIG ENDPOINT (safe key delivery to frontend)
// ==========================================
app.get('/api/config', (req, res) => {
    res.json({
        mapsApiKey: GOOGLE_MAPS_API_KEY || null,
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        model: GEMINI_MODEL,
        activeSessions: sessions.size,
        timestamp: new Date().toISOString(),
    });
});

// ==========================================
// SERVE FRONTEND
// ==========================================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'ap-tourism-grounded.html'));
});

// ==========================================
// START SERVER
// ==========================================
app.listen(PORT, () => {
    console.log(`\n  AP Tourism AI Assistant`);
    console.log(`  ----------------------`);
    console.log(`  Server:  http://localhost:${PORT}`);
    console.log(`  Model:   ${GEMINI_MODEL}`);
    console.log(`  Gemini:  ${GEMINI_API_KEY ? 'Configured' : 'MISSING - set GEMINI_API_KEY in .env'}`);
    console.log(`  Maps:    ${GOOGLE_MAPS_API_KEY ? 'Configured' : 'Not set (maps will be disabled)'}`);
    console.log(`\n  Open http://localhost:${PORT} in your browser.\n`);
});

module.exports = app;

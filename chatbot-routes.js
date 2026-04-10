// chatbot-routes.js - AI Chatbot Routes for Railway System
const OpenAI = require('openai');

// Initialize OpenAI client to connect to Gemini
const openai = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY || 'your-gemini-api-key',
  baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/'
});

// Database query tools for the AI
const tools = [
  {
    type: "function",
    function: {
      name: "search_trains",
      description: "Search for trains between two stations. Returns train details including number, name, departure/arrival times, and distance.",
      parameters: {
        type: "object",
        properties: {
          from_station: {
            type: "string",
            description: "Departure station name (e.g., MUMBAI CENTRAL, NEW DELHI)"
          },
          to_station: {
            type: "string",
            description: "Arrival station name (e.g., CHENNAI CENTRAL, KOLKATA)"
          }
        },
        required: ["from_station", "to_station"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_train_info",
      description: "Get detailed information about a specific train by its number or name.",
      parameters: {
        type: "object",
        properties: {
          train_identifier: {
            type: "string",
            description: "Train number (e.g., 12345) or train name (e.g., RAJDHANI EXPRESS)"
          }
        },
        required: ["train_identifier"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_all_stations",
      description: "Get a list of all available railway stations in the system.",
      parameters: {
        type: "object",
        properties: {},
        required: []
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_train_route",
      description: "Get the complete route/stops for a specific train.",
      parameters: {
        type: "object",
        properties: {
          train_number: {
            type: "string",
            description: "The train number (e.g., 12345)"
          }
        },
        required: ["train_number"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "check_coach_classes",
      description: "Get available coach classes and their approximate prices for a route.",
      parameters: {
        type: "object",
        properties: {
          from_station: {
            type: "string",
            description: "Departure station"
          },
          to_station: {
            type: "string",
            description: "Arrival station"
          }
        },
        required: ["from_station", "to_station"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "execute_sql_select",
      description: "ADVANCED ONLY: Run a raw READ-ONLY SQL SELECT query against the RailBook MySQL database to answer ANY complex user question about bookings, users, revenue, exact train details, routes, or passengers. You must ONLY write SELECT queries.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The raw SQL SELECT string to execute. Example: 'SELECT * FROM bookings WHERE user_id = 1 LIMIT 5'"
          }
        },
        required: ["query"]
      }
    }
  }
];

// Tool execution functions
async function executeTools(toolName, toolInputRaw, db) {
  return new Promise((resolve, reject) => {
    let toolInput;
    try {
      toolInput = typeof toolInputRaw === 'string' ? JSON.parse(toolInputRaw) : toolInputRaw;
    } catch (e) {
      return reject(new Error('Invalid tool input JSON'));
    }
    switch (toolName) {
      case 'search_trains':
        searchTrains(db, toolInput.from_station, toolInput.to_station, resolve, reject);
        break;
      
      case 'get_train_info':
        getTrainInfo(db, toolInput.train_identifier, resolve, reject);
        break;
      
      case 'get_all_stations':
        getAllStations(db, resolve, reject);
        break;
      
      case 'get_train_route':
        getTrainRoute(db, toolInput.train_number, resolve, reject);
        break;
      
      case 'check_coach_classes':
        checkCoachClasses(db, toolInput.from_station, toolInput.to_station, resolve, reject);
        break;
      
      case 'execute_sql_select':
        if (!toolInput.query || !toolInput.query.trim().toUpperCase().startsWith('SELECT')) {
           return resolve(JSON.stringify({ error: 'Only SELECT queries are allowed for security reasons.' }));
        }
        db.query(toolInput.query, (err, results) => {
           if (err) return resolve(JSON.stringify({ error: err.message }));
           
           // Properly limit array size instead of truncating JSON string
           let safeResults = Array.isArray(results) ? results.slice(0, 100) : results;
           resolve(JSON.stringify(safeResults)); 
        });
        break;
      
      default:
        reject(new Error('Unknown tool: ' + toolName));
    }
  });
}

// Database query functions
function searchTrains(db, fromStation, toStation, resolve, reject) {
  const query = `
    SELECT DISTINCT
      t.id,
      t.train_number,
      t.train_name,
      t.base_price,
      r1.station_name as from_station,
      r1.departure_time,
      r2.station_name as to_station,
      r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id
    JOIN train_routes r2 ON t.id = r2.train_id
    WHERE UPPER(TRIM(r1.station_name)) LIKE ?
    AND UPPER(TRIM(r2.station_name)) LIKE ?
    AND r1.station_order < r2.station_order
    ORDER BY r1.departure_time
    LIMIT 10
  `;
  
  db.query(query, [`%${fromStation.toUpperCase()}%`, `%${toStation.toUpperCase()}%`], (err, results) => {
    if (err) return reject(err);
    resolve(JSON.stringify(results));
  });
}

function getTrainInfo(db, identifier, resolve, reject) {
  const query = `
    SELECT DISTINCT
      t.*,
      r1.station_name as source,
      r1.departure_time,
      r2.station_name as destination,
      r2.arrival_time
    FROM trains t
    LEFT JOIN train_routes r1 ON t.id = r1.train_id AND r1.station_order = 1
    LEFT JOIN train_routes r2 ON t.id = r2.train_id AND r2.station_order = (
      SELECT MAX(station_order) FROM train_routes WHERE train_id = t.id
    )
    WHERE t.train_number LIKE ? OR UPPER(t.train_name) LIKE ?
    LIMIT 5
  `;
  
  db.query(query, [`%${identifier}%`, `%${identifier.toUpperCase()}%`], (err, results) => {
    if (err) return reject(err);
    resolve(JSON.stringify(results));
  });
}

function getAllStations(db, resolve, reject) {
  const query = `
    SELECT DISTINCT UPPER(TRIM(station_name)) as station
    FROM train_routes
    ORDER BY station
    LIMIT 100
  `;
  
  db.query(query, (err, results) => {
    if (err) return reject(err);
    resolve(JSON.stringify(results.map(r => r.station)));
  });
}

function getTrainRoute(db, trainNumber, resolve, reject) {
  const query = `
    SELECT 
      r.station_name,
      r.station_order,
      r.arrival_time,
      r.departure_time,
      r.distance_from_start
    FROM train_routes r
    JOIN trains t ON r.train_id = t.id
    WHERE t.train_number = ?
    ORDER BY r.station_order
  `;
  
  db.query(query, [trainNumber], (err, results) => {
    if (err) return reject(err);
    resolve(JSON.stringify(results));
  });
}

function checkCoachClasses(db, fromStation, toStation, resolve, reject) {
  const coachClasses = [
    { code: '1AC', name: 'First AC', baseMultiplier: 3 },
    { code: '2AC', name: 'Second AC', baseMultiplier: 2 },
    { code: '3AC', name: 'Third AC', baseMultiplier: 1.5 },
    { code: 'SL', name: 'Sleeper', baseMultiplier: 1 },
    { code: 'General', name: 'General', baseMultiplier: 0.75 }
  ];
  
  const query = `
    SELECT DISTINCT t.base_price,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id
    JOIN train_routes r2 ON t.id = r2.train_id
    WHERE UPPER(TRIM(r1.station_name)) LIKE ?
    AND UPPER(TRIM(r2.station_name)) LIKE ?
    AND r1.station_order < r2.station_order
    LIMIT 1
  `;
  
  db.query(query, [`%${fromStation.toUpperCase()}%`, `%${toStation.toUpperCase()}%`], (err, results) => {
    if (err) return reject(err);
    
    if (results.length === 0) {
      return resolve(JSON.stringify({ error: "No trains found for this route" }));
    }
    
    const basePrice = results[0].base_price || 500;
    const classInfo = coachClasses.map(c => ({
      class: c.code,
      name: c.name,
      approximate_price: Math.round(basePrice * c.baseMultiplier)
    }));
    
    resolve(JSON.stringify(classInfo));
  });
}

// Main chatbot handler
async function handleChatbot(req, res, db) {
  try {
    const { messages } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Invalid messages format' });
    }

    // System prompt for the AI
    const systemPrompt = `You are an advanced AI assistant exclusively for RailBook, an Indian railway ticket booking system.

Your strict goal is to answer ANY AND ALL queries correctly concerning the RailBook database, trains, bookings, users, or tickets, using your advanced tools.
HOWEVER, you must politely decline ANY questions outside the scope of railways, travel, your database, or the app itself. YOU ARE NOT A GENERAL PURPOSE ASSISTANT.

You have an advanced "execute_sql_select" tool. If the user asks a specific or complex question about the database (e.g., "how many users are registered?", "what are the bookings for jenil?", "how much revenue was made?", "list the longest routes"), YOU MUST write and execute a raw SQL SELECT query to find the answer.

Here is the database schema for your execute_sql_select tool:
- users (id, email, mobile, password)
- trains (id, train_number, train_name, base_price, total_seats)
- train_routes (id, train_id, station_name, station_order, arrival_time, departure_time, distance_from_start)
- seats (id, train_id, coach_class, seat_number, price)
- bookings (id, user_id, train_id, from_station, to_station, from_station_order, to_station_order, coach_class, booking_date, journey_date, status(pending/confirmed/cancelled), total_amount, base_amount, meal_amount, gst_amount)
- passenger_details (id, booking_id, seat_id, passenger_name, age, gender, berth_preference, meal_preference)
- payments (id, booking_id, payment_method, amount, payment_date, status)

Guidelines:
- First attempt to use specific tools (like search_trains). If they are insufficient, use the 'execute_sql_select' tool to answer their DB-related questions!
- NEVER refuse a railway or database-related query.
- DO NOT answer outside general knowledge questions (e.g. coding, unrelated science). Polietly redirect them back to the database or trains.
- Summarize SQL results cleanly and conversationally for the user.`;

    let conversationMessages = [
      { role: "system", content: systemPrompt },
      ...messages
    ];
    let responseText = "";
    let loopCount = 0;
    
    // Agentic loop for tool use
    while (loopCount < 4) {
      loopCount++;
      const completion = await openai.chat.completions.create({
        model: 'gemini-2.5-flash',
        messages: conversationMessages,
        tools: tools,
        tool_choice: "auto"
      });

      const responseMessage = completion.choices[0].message;
      if (responseMessage.content === null) {
        responseMessage.content = "";
      }
      conversationMessages.push(responseMessage);

      // Check if we need to execute tools
      if (!responseMessage.tool_calls || responseMessage.tool_calls.length === 0) {
        // No more tools to execute, return final response
        responseText = responseMessage.content || "I have analyzed the database for your query.";
        break;
      }

      // Execute the tools
      for (const toolCall of responseMessage.tool_calls) {
        console.log('🔧 Executing tool:', toolCall.function.name);
        try {
          const args = JSON.parse(toolCall.function.arguments);
          const toolResult = await executeTools(toolCall.function.name, args, db);
          
          conversationMessages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: toolCall.function.name,
            content: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult)
          });
          
          console.log('✅ Tool result obtained');
        } catch (toolError) {
          console.error('❌ Tool execution error:', toolError);
          conversationMessages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: toolCall.function.name,
            content: JSON.stringify({ error: toolError.message })
          });
        }
      }
    }

    if (loopCount >= 4) {
      console.warn("⚠️ Chatbot Hit API Tool Loop Limit!");
      responseText = "This question requires too many database queries, please ask a simpler question.";
    }

    res.json({
      response: responseText,
      usage: null
    });

  } catch (error) {
    console.error('❌ Chatbot error:', error);
    
    // Safely catch RateLimitError and respond directly to the user
    if (error.status === 429 || (error.message && error.message.includes('429'))) {
      return res.json({
        response: "🚂 **System Cooldown Active:** I am currently receiving too many requests too quickly! I'm on a free API tier and need a brief rest. Please wait about 1-2 full minutes for my rate-lights to turn green, and ask me again! 💨",
        usage: null
      });
    }

    res.status(500).json({ 
      error: 'An error occurred processing your request',
      details: error.message 
    });
  }
}

module.exports = { handleChatbot };
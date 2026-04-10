// importCompleteRoutesWithClasses_FIXED.js - Works with any seat table structure
const fs = require('fs');
const mysql = require('mysql2/promise');
const readline = require('readline');

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'railway_system'
};

// Parse CSV line properly
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Calculate duration between two times
function calculateDuration(departureTime, arrivalTime) {
  try {
    const [depH, depM] = departureTime.split(':').map(Number);
    const [arrH, arrM] = arrivalTime.split(':').map(Number);
    let arrMin = arrH * 60 + arrM;
    let depMin = depH * 60 + depM;
    if (arrMin < depMin) arrMin += 24 * 60;
    const diff = arrMin - depMin;
    return `${Math.floor(diff / 60)}h ${diff % 60}m`;
  } catch {
    return '2h 0m';
  }
}

// Generate seats for all coach classes - FIXED VERSION
async function generateSeatsForTrain(connection, trainId, basePrice, seatColumns) {
  const coachClasses = [
    { code: '1AC', prefix: 'A', count: 10, multiplier: 3 },
    { code: '2AC', prefix: 'B', count: 20, multiplier: 2 },
    { code: '3AC', prefix: 'C', count: 30, multiplier: 1.5 },
    { code: 'SL', prefix: 'D', count: 30, multiplier: 1 },
    { code: 'General', prefix: 'E', count: 10, multiplier: 0.75 }
  ];

  let totalSeatsCreated = 0;

  for (const coach of coachClasses) {
    const seatPrice = Math.round(basePrice * coach.multiplier);
    
    for (let i = 1; i <= coach.count; i++) {
      const seatNumber = `${coach.prefix}${i}`;
      
      try {
        // Build dynamic INSERT based on available columns
        let insertQuery = 'INSERT INTO seats (train_id, seat_number';
        let values = [trainId, seatNumber];
        
        if (seatColumns.includes('coach_class')) {
          insertQuery += ', coach_class';
          values.push(coach.code);
        }
        
        if (seatColumns.includes('seat_class')) {
          insertQuery += ', seat_class';
          values.push(coach.code);
        }
        
        if (seatColumns.includes('base_price')) {
          insertQuery += ', base_price';
          values.push(seatPrice);
        }
        
        if (seatColumns.includes('price')) {
          insertQuery += ', price';
          values.push(seatPrice);
        }
        
        if (seatColumns.includes('is_booked')) {
          insertQuery += ', is_booked';
          values.push(false);
        }
        
        insertQuery += ') VALUES (' + values.map(() => '?').join(', ') + ')';
        
        await connection.execute(insertQuery, values);
        totalSeatsCreated++;
      } catch (err) {
        console.log(`⚠️  Error creating seat ${seatNumber}:`, err.message);
      }
    }
  }

  return totalSeatsCreated;
}

async function importTrains() {
  const csvFile = process.argv[2] || 'trains.csv';
  
  if (!fs.existsSync(csvFile)) {
    console.log('❌ CSV file not found!');
    console.log('Usage: node importCompleteRoutesWithClasses_FIXED.js <csv_file>');
    process.exit(1);
  }

  console.log('\n🚂 COMPLETE ROUTE IMPORT WITH COACH CLASSES (FIXED)\n================================\n');
  console.log('📁 File:', csvFile);

  const connection = await mysql.createConnection(dbConfig);
  
  // Get table structure for BOTH trains and seats
  console.log('🔍 Analyzing database schema...');
  
  const [trainColumns] = await connection.execute("SHOW COLUMNS FROM trains");
  const trainColumnNames = trainColumns.map(col => col.Field);
  console.log('📋 Trains table columns:', trainColumnNames.join(', '));
  
  const [seatColumns] = await connection.execute("SHOW COLUMNS FROM seats");
  const seatColumnNames = seatColumns.map(col => col.Field);
  console.log('📋 Seats table columns:', seatColumnNames.join(', '));
  
  // Check if coach_class exists
  if (!seatColumnNames.includes('coach_class')) {
    console.log('\n⚠️  WARNING: seats table does not have coach_class column!');
    console.log('💡 Run this SQL first:');
    console.log('   ALTER TABLE seats ADD COLUMN coach_class VARCHAR(20) AFTER seat_number;\n');
    console.log('Continue anyway? Seats will be created without coach_class.');
    console.log('Press Ctrl+C to cancel, or wait 5 seconds to continue...');
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  
  // Clear existing data
  console.log('\n🗑️  Clearing old data...');
  await connection.execute('SET FOREIGN_KEY_CHECKS = 0');
  await connection.execute('TRUNCATE TABLE payments');
  await connection.execute('TRUNCATE TABLE seat_bookings');
  await connection.execute('TRUNCATE TABLE bookings');
  await connection.execute('TRUNCATE TABLE seats');
  await connection.execute('TRUNCATE TABLE train_routes');
  await connection.execute('TRUNCATE TABLE trains');
  await connection.execute('SET FOREIGN_KEY_CHECKS = 1');
  console.log('✅ Old data cleared\n');

  const rl = readline.createInterface({
    input: fs.createReadStream(csvFile),
    crlfDelay: Infinity
  });

  let lineNumber = 0;
  let trainCount = 0;
  let routeCount = 0;
  let seatCount = 0;
  let skippedRows = 0;
  
  const trainRoutes = new Map();

  // First pass: Collect route data
  console.log('📖 Reading CSV file...\n');
  
  for await (const line of rl) {
    lineNumber++;
    if (lineNumber === 1) continue;

    const fields = parseCSVLine(line);
    
    if (fields.length < 12) {
      skippedRows++;
      continue;
    }

    const trainNo = fields[0].trim();
    const trainName = fields[1].trim().toUpperCase();
    const stationOrder = parseInt(fields[2].trim()) || 0;
    const stationName = fields[4].trim().toUpperCase();
    const arrivalTime = fields[5].trim();
    const departureTime = fields[6].trim();
    const distance = parseInt(fields[7].trim()) || 0;
    const sourceName = fields[9].trim().toUpperCase();
    const destName = fields[11].trim().toUpperCase();

    if (!trainNo || !trainName || !stationName) {
      skippedRows++;
      continue;
    }

    if (!trainRoutes.has(trainNo)) {
      trainRoutes.set(trainNo, []);
    }
    
    trainRoutes.get(trainNo).push({
      trainName,
      stationOrder,
      stationName,
      arrivalTime: arrivalTime === '00:00:00' ? null : arrivalTime,
      departureTime: departureTime === '00:00:00' ? null : departureTime,
      distance,
      sourceName,
      destName
    });
  }

  console.log(`✅ Found ${trainRoutes.size} unique trains\n`);
  console.log('💾 Importing trains, routes, and seats with coach classes...\n');

  const today = new Date().toISOString().split('T')[0];

  // Second pass: Insert trains and routes
  for (const [trainNo, routes] of trainRoutes.entries()) {
    if (routes.length === 0) continue;

    routes.sort((a, b) => a.stationOrder - b.stationOrder);

    // Remove duplicate station orders
    const uniqueRoutes = [];
    const seenOrders = new Set();
    for (const route of routes) {
      if (!seenOrders.has(route.stationOrder)) {
        uniqueRoutes.push(route);
        seenOrders.add(route.stationOrder);
      }
    }

    if (uniqueRoutes.length === 0) continue;

    const firstStation = uniqueRoutes[0];
    const lastStation = uniqueRoutes[uniqueRoutes.length - 1];
    const trainName = firstStation.trainName;
    const source = firstStation.sourceName || firstStation.stationName;
    const destination = lastStation.destName || lastStation.stationName;
    const departureTime = firstStation.departureTime || '00:00:00';
    const arrivalTime = lastStation.arrivalTime || '23:59:00';
    const totalDistance = lastStation.distance;
    const duration = calculateDuration(departureTime, arrivalTime);

    try {
      // Build INSERT query based on available columns
      let insertQuery = 'INSERT INTO trains (train_number, train_name';
      let insertValues = [trainNo, trainName];
      
      if (trainColumnNames.includes('source')) {
        insertQuery += ', source';
        insertValues.push(source);
      }
      if (trainColumnNames.includes('destination')) {
        insertQuery += ', destination';
        insertValues.push(destination);
      }
      if (trainColumnNames.includes('departure_time')) {
        insertQuery += ', departure_time';
        insertValues.push(departureTime);
      }
      if (trainColumnNames.includes('arrival_time')) {
        insertQuery += ', arrival_time';
        insertValues.push(arrivalTime);
      }
      if (trainColumnNames.includes('duration')) {
        insertQuery += ', duration';
        insertValues.push(duration);
      }
      if (trainColumnNames.includes('departure_date')) {
        insertQuery += ', departure_date';
        insertValues.push(today);
      }
      if (trainColumnNames.includes('departure')) {
        insertQuery += ', departure';
        insertValues.push(today);
      }
      if (trainColumnNames.includes('base_price')) {
        insertQuery += ', base_price';
        insertValues.push(500);
      }
      if (trainColumnNames.includes('price')) {
        insertQuery += ', price';
        insertValues.push(500);
      }
      if (trainColumnNames.includes('total_seats')) {
        insertQuery += ', total_seats';
        insertValues.push(100);
      }
      
      insertQuery += ') VALUES (' + insertValues.map(() => '?').join(', ') + ')';

      const [result] = await connection.execute(insertQuery, insertValues);
      const trainId = result.insertId;
      trainCount++;

      // Generate seats for all coach classes
      const seatsCreated = await generateSeatsForTrain(connection, trainId, 500, seatColumnNames);
      seatCount += seatsCreated;

      // Insert route stations
      for (const route of uniqueRoutes) {
        try {
          await connection.execute(
            `INSERT INTO train_routes 
             (train_id, station_name, station_order, arrival_time, departure_time, distance_from_start)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [trainId, route.stationName, route.stationOrder, route.arrivalTime, route.departureTime, route.distance]
          );
          routeCount++;
        } catch (err) {
          if (!err.message.includes('Duplicate entry')) {
            throw err;
          }
        }
      }

      if (trainCount % 50 === 0) {
        console.log(`✅ Processed ${trainCount} trains, ${routeCount} routes, ${seatCount} seats...`);
      }

    } catch (err) {
      console.log(`⚠️  Train ${trainNo}: ${err.message}`);
      skippedRows++;
    }
  }

  console.log('\n================================');
  console.log('✅ IMPORT COMPLETED!');
  console.log('================================');
  console.log(`🚂 Trains imported: ${trainCount}`);
  console.log(`🛤️  Route stations: ${routeCount}`);
  console.log(`💺 Total seats: ${seatCount}`);
  console.log(`⚠️  Trains skipped: ${skippedRows}`);
  console.log('================================\n');

  // Show summary
  console.log('📊 SUMMARY:\n');
  
  const [stations] = await connection.execute(
    'SELECT COUNT(DISTINCT station_name) as count FROM train_routes'
  );
  console.log(`✅ Unique stations: ${stations[0].count}`);

  if (seatColumnNames.includes('coach_class')) {
    console.log('\n💺 Seats by Coach Class (First Train):\n');
    const [seatsByClass] = await connection.execute(`
      SELECT coach_class, COUNT(*) as count, price
      FROM seats
      WHERE train_id = (SELECT id FROM trains LIMIT 1)
      GROUP BY coach_class, price
      ORDER BY FIELD(coach_class, '1AC', '2AC', '3AC', 'SL', 'General')
    `);
    seatsByClass.forEach(c => {
      console.log(`   ${c.coach_class}: ${c.count} seats @ ₹${c.price}`);
    });
  } else {
    console.log('\n⚠️  Seats created without coach_class column');
    console.log('   Add coach_class column to enable class-based booking');
  }

  console.log('\n🚂 Sample Trains (first 3):\n');
  const [trainList] = await connection.execute(`
    SELECT t.train_number, t.train_name,
           GROUP_CONCAT(r.station_name ORDER BY r.station_order SEPARATOR ' → ') as route
    FROM trains t
    JOIN train_routes r ON t.id = r.train_id
    GROUP BY t.id
    LIMIT 3
  `);
  trainList.forEach(t => {
    console.log(`   ${t.train_number}: ${t.train_name}`);
    console.log(`   Route: ${t.route}\n`);
  });

  console.log('================================');
  console.log('🎉 IMPORT COMPLETE!');
  console.log('================================');
  console.log('Next steps:');
  console.log('1. Start server: node server.js');
  console.log('2. Visit: http://localhost:3000');
  if (seatColumnNames.includes('coach_class')) {
    console.log('3. Select from 5 coach classes when booking!');
  }
  console.log('================================\n');

  await connection.end();
  process.exit(0);
}

importTrains().catch(err => {
  console.error('❌ Error:', err.message);
  console.error(err.stack);
  process.exit(1);
});
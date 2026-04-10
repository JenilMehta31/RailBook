// server.js - Railway System with FIXED CONSISTENT PRICING
require('dotenv').config();
const express = require('express');
const mysql = require('mysql');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const axios = require('axios');
const app = express();

// ==================== NODEMAILER OTP CONFIG ====================
const nodemailer = require('nodemailer');
const OTP_EXPIRY_MINUTES = 5;

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function sendEmailOTP(email, otp) {
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: 'jenilnmehta@gmail.com', // ⬅️ Replace this with your Gmail
        pass: 'gnmk dadv xxkk jawh'     // ⬅️ Replace this with your 16-digit Google App Password
      }
    });

    const mailOptions = {
      from: '"RailBook Security" <no-reply@railbook.com>',
      to: email,
      subject: 'Your RailBook Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; text-align: center; padding: 20px;">
          <h2 style="color: #4f46e5;">🚂 RailBook Login Protocol</h2>
          <p>Your One-Time Password to securely access your account is:</p>
          <h1 style="font-size: 32px; letter-spacing: 5px; color: #1e293b; background: #f1f5f9; padding: 15px; border-radius: 10px; display: inline-block;">${otp}</h1>
          <p style="color: #64748b; font-size: 14px;">This code expires in <strong>${OTP_EXPIRY_MINUTES} minutes</strong>. Do not share it with anyone.</p>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('📧 OTP sent to email:', email);
    return info.messageId;
  } catch (error) {
    console.error('❌ Email sending error:', error.message);
    throw error;
  }
}

// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// MySQL Connection
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '', // ← Empty password
  database: 'railway_system'
});

// Session Middleware (MUST come BEFORE passenger routes!)
app.use(session({
  secret: 'railway_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 1000 * 60 * 60 * 24 }
}));

// ✅ CORRECT: Passenger routes AFTER session
const passengerRoutes = require('./passenger-routes');
passengerRoutes(app, db);


// Cleanup function
function cleanupExpiredBookings() {
  console.log('\n🧹 Running cleanup at:', new Date().toLocaleString());

  // Step 1: Find expired bookings (pending for more than 15 minutes)
  const findExpiredQuery = `
    SELECT b.id, b.user_id, b.train_id, b.booking_date, b.status
    FROM bookings b
    WHERE b.status = 'pending'
    AND b.booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
  `;

  db.query(findExpiredQuery, (err, expiredBookings) => {
    if (err) {
      console.error('❌ Error finding expired bookings:', err);
      return;
    }

    if (expiredBookings.length === 0) {
      console.log('✅ No expired bookings found');
      return;
    }

    console.log(`⏰ Found ${expiredBookings.length} expired booking(s)`);

    expiredBookings.forEach(booking => {
      console.log(`   - Booking ID: ${booking.id} (Created: ${booking.booking_date})`);
    });

    // Step 2: Delete seat_bookings for these expired bookings (frees up seats)
    const deleteSeatBookingsQuery = `
      DELETE sb FROM seat_bookings sb
      JOIN bookings b ON sb.booking_id = b.id
      WHERE b.status = 'pending'
      AND b.booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
    `;

    db.query(deleteSeatBookingsQuery, (err, result) => {
      if (err) {
        console.error('❌ Error deleting seat bookings:', err);
        return;
      }

      if (result.affectedRows > 0) {
        console.log(`✅ Released ${result.affectedRows} seat(s)`);
      }

      // Step 3: Get expired booking IDs first
const getExpiredIdsQuery = `
  SELECT id FROM bookings
  WHERE status = 'pending'
  AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
`;

db.query(getExpiredIdsQuery, (err, results) => {
  if (err) {
    console.error('❌ Error fetching expired IDs:', err);
    return;
  }

  const ids = results.map(r => r.id);

  if (ids.length === 0) {
    console.log('✅ No passenger details to delete');
    return;
  }

  // Now delete WITHOUT touching bookings table
  const deletePassengerDetailsQuery = `
    DELETE FROM passenger_details
    WHERE booking_id IN (?)
  `;

  db.query(deletePassengerDetailsQuery, [ids], (err, result) => {
    if (err) {
      console.error('❌ Error deleting passenger details:', err);
      return;
    }

    console.log(`✅ Deleted ${result.affectedRows} passenger detail(s)`);
  });
});

        // Step 4: Mark bookings as 'expired' (or delete them completely)
        // Option A: Mark as expired (keeps history)
        const updateBookingsQuery = `
          UPDATE bookings 
          SET status = 'expired'
          WHERE status = 'pending'
          AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
        `;

        db.query(updateBookingsQuery, (err, result) => {
          if (err) {
            console.error('❌ Error updating booking status:', err);
            return;
          }

          if (result.affectedRows > 0) {
            console.log(`✅ Marked ${result.affectedRows} booking(s) as expired`);
          }

          console.log('🧹 Cleanup completed\n');
        });

        // Option B: Delete expired bookings completely (uncomment if you prefer this)
        /*
        const deleteBookingsQuery = `
          DELETE FROM bookings
          WHERE status = 'pending'
          AND booking_date < DATE_SUB(NOW(), INTERVAL 15 MINUTE)
        `;
        
        db.query(deleteBookingsQuery, (err, result) => {
          if (err) {
            console.error('❌ Error deleting bookings:', err);
            return;
          }
          
          if (result.affectedRows > 0) {
            console.log(`✅ Deleted ${result.affectedRows} expired booking(s)`);
          }
          
          console.log('🧹 Cleanup completed\n');
        });
        */
      });
    });
  };

// Run on server start
db.connect((err) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
    console.log('\n💡 Solutions:');
    console.log('   1. Make sure MySQL is running');
    console.log('   2. Check database credentials');
    console.log('   3. Run: mysql -u root -p < database.sql');
    process.exit(1);
  } else {
    console.log('✅ MySQL Connected Successfully');
    cleanupExpiredBookings();
    setInterval(cleanupExpiredBookings, 5 * 60 * 1000);
  }
});

db.on('error', (err) => {
  console.error('❌ Database error:', err);
  if (err.code === 'PROTOCOL_CONNECTION_LOST') {
    console.log('Attempting to reconnect...');
  }
});

// Session Middleware
app.use(session({
  secret: 'railway_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 1000 * 60 * 60 * 24 }
}));

app.get('/', (req, res) => {
  if (req.session.userId) {
    res.redirect('/home');
  } else {
    res.redirect('/login');
  }
});

// DYNAMIC PRICING CALCULATOR
// ====================
// Realistic IRCTC-style Pricing Function
// ====================
function calculateDynamicPrice(coachClass, bookedSeats, totalSeats, travelDate, distance) {
  // 1️⃣ Base fare per km for each class (approx. IRCTC averages)
  const farePerKm = {
    'General': 0.6,
    'SL': 1.0,     // Sleeper
    '3AC': 1.8,
    '2AC': 2.5,
    '1AC': 4.0
  };

  const baseFarePerKm = farePerKm[coachClass] || 1.0; // default 1.0 if class not found
  let finalPrice = distance * baseFarePerKm;

  // 2️⃣ Occupancy adjustment (gentle scaling)
  const occupancyRate = (bookedSeats / totalSeats) * 100;
  if (occupancyRate > 90) finalPrice *= 1.25;
  else if (occupancyRate > 75) finalPrice *= 1.15;
  else if (occupancyRate > 50) finalPrice *= 1.05;
  else if (occupancyRate < 20) finalPrice *= 0.9;

  // 3️⃣ Date-based adjustment (days before travel)
  const today = new Date();
  const tripDate = new Date(travelDate);
  const daysUntilTrip = Math.floor((tripDate - today) / (1000 * 60 * 60 * 24));

  if (daysUntilTrip <= 1) finalPrice *= 1.1;     // last-minute slightly higher
  else if (daysUntilTrip <= 3) finalPrice *= 1.05;
  else if (daysUntilTrip >= 30) finalPrice *= 0.95; // early booking small discount

  // 4️⃣ Weekend premium (5% bump)
  const dayOfWeek = tripDate.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) finalPrice *= 1.05;

  // 5️⃣ Service charge and rounding
  finalPrice += 15; // standard small service charge


  // 6️⃣ Safety cap for realism (avoid excessive fares)
  if (finalPrice > distance * baseFarePerKm * 2) {
    finalPrice = Math.round(distance * baseFarePerKm * 2);
  }

  return parseFloat(finalPrice.toFixed(0));
}
// Add this helper function near the top of your server.js (after the calculateDynamicPrice function)

// GST Configuration
const GST_RATE = 0.05; // 5%
const GST_APPLICABLE_CLASSES = ['1AC', '2AC', '3AC'];

function calculateGST(coachClass, baseAmount) {
  if (GST_APPLICABLE_CLASSES.includes(coachClass)) {
    // ✅ FIXED: Return exact decimal, no rounding
    return parseFloat((baseAmount * GST_RATE).toFixed(2));
  }
  return 0;
}


// Calculate duration
// Calculate duration with better multi-day detection
function calculateDuration(depTime, arrTime, distance = null) {
  try {
    const [depH, depM] = depTime.split(':').map(Number);
    const [arrH, arrM] = arrTime.split(':').map(Number);

    let depMin = depH * 60 + depM;
    let arrMin = arrH * 60 + arrM;

    // Calculate base difference
    let diff = arrMin - depMin;

    // If negative, train crosses at least one midnight
    if (diff < 0) {
      diff += 24 * 60;
    }

    // Intelligent distance-based day detection for multi-day journeys
    if (distance && distance > 0) {
      // Average train speed in India: 50-60 km/h for long distance trains
      const REALISTIC_AVG_SPEED = 55; // km/h
      const MAX_SPEED = 130; // km/h (even Rajdhani/Shatabdi don't exceed this much)

      let currentSpeedKmh = distance / (diff / 60);

      // Keep adding days while speed is unrealistically high
      while (currentSpeedKmh > MAX_SPEED && diff < 10 * 24 * 60) {
        diff += 24 * 60;
        currentSpeedKmh = distance / (diff / 60);
      }

      // For very long distances (>2000 km), use realistic average speed
      if (distance > 2000) {
        const estimatedHours = distance / REALISTIC_AVG_SPEED;
        const estimatedMinutes = Math.round(estimatedHours * 60);

        // If current calculation is way off, use the realistic estimate
        if (Math.abs(diff - estimatedMinutes) > 12 * 60) { // More than 12 hours off
          diff = estimatedMinutes;
        }
      }

      // Special handling for ultra-long routes (>3500 km like Vivek Express)
      if (distance > 3500) {
        const estimatedHours = distance / 50; // Slower average for very long routes
        diff = Math.round(estimatedHours * 60);
      }
    }

    if (diff < 0) return 'N/A';

    const totalHours = Math.floor(diff / 60);
    const minutes = diff % 60;

    return `${totalHours}h ${minutes}m`;

  } catch (error) {
    console.error('Duration calculation error:', error);
    return 'N/A';
  }
}

// Calculate arrival date for multi-day journeys
function calculateArrivalDate(departureDate, departureTime, arrivalTime, distance = null) {
  try {
    // Parse departure date
    const depDate = new Date(departureDate);

    // Parse times
    const [depH, depM] = departureTime.split(':').map(Number);
    const [arrH, arrM] = arrivalTime.split(':').map(Number);

    // Calculate minutes from midnight
    let depMin = depH * 60 + depM;
    let arrMin = arrH * 60 + arrM;

    // Calculate difference
    let diff = arrMin - depMin;

    // If negative, train crosses midnight
    if (diff < 0) {
      diff += 24 * 60;
    }

    // Use same logic as calculateDuration for consistency
    if (distance && distance > 0) {
      const REALISTIC_AVG_SPEED = 55;
      const MAX_SPEED = 130;

      let currentSpeedKmh = distance / (diff / 60);

      while (currentSpeedKmh > MAX_SPEED && diff < 10 * 24 * 60) {
        diff += 24 * 60;
        currentSpeedKmh = distance / (diff / 60);
      }

      if (distance > 2000) {
        const estimatedHours = distance / REALISTIC_AVG_SPEED;
        const estimatedMinutes = Math.round(estimatedHours * 60);

        if (Math.abs(diff - estimatedMinutes) > 12 * 60) {
          diff = estimatedMinutes;
        }
      }

      if (distance > 3500) {
        const estimatedHours = distance / 50;
        diff = Math.round(estimatedHours * 60);
      }
    }

    // Calculate arrival date
    const arrivalDate = new Date(depDate);
    arrivalDate.setMinutes(arrivalDate.getMinutes() + diff);

    // Format as YYYY-MM-DD
    const year = arrivalDate.getFullYear();
    const month = String(arrivalDate.getMonth() + 1).padStart(2, '0');
    const day = String(arrivalDate.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;

  } catch (error) {
    console.error('Arrival date calculation error:', error);
    return departureDate;
  }
}

// Login
app.get('/login', (req, res) => res.render('auth', { message: '', mode: 'login' }));

app.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).render('auth', { message: 'Please provide email and password', mode: 'login' });
  }

  db.query('SELECT * FROM users WHERE email = ?', [email], async (error, results) => {
    if (error || !results || results.length === 0) {
      return res.status(401).render('auth', { message: 'Email or password is incorrect', mode: 'login' });
    }

    const user = results[0];
    const passwordMatch = bcrypt.compareSync(password, user.password);
    if (!passwordMatch) {
      return res.status(401).render('auth', { message: 'Email or password is incorrect', mode: 'login' });
    }

    // Check if user has mobile number
    if (!user.mobile) {
      // No mobile → log in directly (legacy user)
      req.session.userId = user.id;
      req.session.user = user;
      return res.status(200).redirect('/home');
    }

    // Generate and send OTP
    const otp = generateOTP();
    req.session.pendingOtp = otp;
    req.session.pendingOtpExpiry = Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000;
    req.session.pendingUserId = user.id;
    req.session.pendingUser = user;
    req.session.pendingMobile = user.mobile;

    try {
      await sendEmailOTP(user.email, otp);
      console.log('📧 OTP sent for login to email:', user.email);
    } catch (err) {
      console.error('❌ Failed to send target OTP email, allowing mock login anyway');
      console.log('👉 [DEV BLOCK BYPASS] Test OTP is:', otp);
      // If Email fails (keys missing), mock output allows successful login test flow
    }

    const maskedMobile = '******' + user.mobile.slice(-4);
    const maskedEmail = user.email.substring(0, 3) + '****@' + user.email.split('@')[1];
    return res.render('verify-otp', {
      message: '',
      mobile: maskedEmail, // Pass email to UI instead of mobile
      expiryMinutes: OTP_EXPIRY_MINUTES
    });
  });
});

// REPLACE the register routes in server.js with these fixed versions

// ==================== REGISTER ROUTES ====================

// GET /register - Show registration form
app.get('/register', (req, res) => {
  res.render('auth', { message: '', mode: 'register' });
});

// POST /register - Process registration
app.post('/register', (req, res) => {
  const { email, mobile, password, passwordConfirm } = req.body;

  console.log('\n📝 Registration attempt:', email);

  // Validation
  if (!email || !mobile || !password || !passwordConfirm) {
    console.log('❌ Missing fields');
    return res.status(400).render('auth', {
      message: 'Please fill all fields',
      mode: 'register'
    });
  }

  // Email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    console.log('❌ Invalid email format');
    return res.status(400).render('auth', {
      message: 'Please enter a valid email address',
      mode: 'register'
    });
  }

  // Mobile validation
  const mobileRegex = /^[6-9][0-9]{9}$/;
  if (!mobileRegex.test(mobile)) {
    console.log('❌ Invalid mobile number');
    return res.status(400).render('auth', {
      message: 'Please enter a valid 10-digit Indian mobile number',
      mode: 'register'
    });
  }

  // Password match check
  if (password !== passwordConfirm) {
    console.log('❌ Passwords do not match');
    return res.status(400).render('auth', {
      message: 'Passwords do not match',
      mode: 'register'
    });
  }

  // Password length check
  if (password.length < 6) {
    console.log('❌ Password too short');
    return res.status(400).render('auth', {
      message: 'Password must be at least 6 characters',
      mode: 'register'
    });
  }

  // Check if user already exists
  db.query('SELECT email FROM users WHERE email = ?', [email], (error, results) => {
    if (error) {
      console.error('❌ Database error:', error);
      return res.status(500).render('auth', {
        message: 'Database error. Please try again.',
        mode: 'register'
      });
    }

    if (results && results.length > 0) {
      console.log('❌ Email already exists');
      return res.status(400).render('auth', {
        message: 'Email already registered. Please login instead.',
        mode: 'register'
      });
    }

    // Hash password
    let hashedPassword;
    try {
      hashedPassword = bcrypt.hashSync(password, 8);
      console.log('✅ Password hashed');
    } catch (err) {
      console.error('❌ Hashing error:', err);
      return res.status(500).render('auth', {
        message: 'Registration failed. Please try again.',
        mode: 'register'
      });
    }

    // Insert new user
    db.query(
      'INSERT INTO users (email, mobile, password) VALUES (?, ?, ?)',
      [email, mobile, hashedPassword],
      (error, result) => {
        if (error) {
          console.error('❌ Insert error:', error);
          return res.status(400).render('auth', {
            message: 'Registration failed: ' + error.message,
            mode: 'register'
          });
        }

        console.log('✅ User registered successfully:', email);
        console.log('   User ID:', result.insertId);

        // Auto-login after registration
        req.session.userId = result.insertId;
        req.session.user = { id: result.insertId, email: email, mobile: mobile };

        return res.status(201).render('auth', {
          message: 'Registration successful! Redirecting to login...',
          mode: 'register'
        });
      }
    );
  });
});
// ==================== OTP VERIFICATION ROUTES ====================

// Verify OTP
app.post('/verify-otp', (req, res) => {
  const { otp } = req.body;
  const maskedMobile = req.session.pendingMobile ? '******' + req.session.pendingMobile.slice(-4) : '';

  if (!req.session.pendingOtp) {
    return res.redirect('/login');
  }

  // Check expiry
  if (Date.now() > req.session.pendingOtpExpiry) {
    req.session.pendingOtp = null;
    return res.render('verify-otp', {
      message: 'OTP has expired. Please resend.',
      mobile: maskedMobile,
      expiryMinutes: OTP_EXPIRY_MINUTES
    });
  }

  // Compare OTP
  if (otp !== req.session.pendingOtp) {
    return res.render('verify-otp', {
      message: 'Invalid OTP. Please try again.',
      mobile: maskedMobile,
      expiryMinutes: OTP_EXPIRY_MINUTES
    });
  }

  // OTP correct — complete login
  req.session.userId = req.session.pendingUserId;
  req.session.user = req.session.pendingUser;

  // Clear OTP data
  req.session.pendingOtp = null;
  req.session.pendingOtpExpiry = null;
  req.session.pendingUserId = null;
  req.session.pendingUser = null;
  req.session.pendingMobile = null;

  console.log('✅ OTP verified, user logged in');
  return res.redirect('/home');
});

// Resend OTP
app.post('/resend-otp', async (req, res) => {
  const mobile = req.session.pendingMobile;
  if (!mobile) {
    return res.redirect('/login');
  }

  const otp = generateOTP();
  req.session.pendingOtp = otp;
  req.session.pendingOtpExpiry = Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000;

  try {
    await sendOTP(mobile, otp);
    console.log('📱 OTP resent to', mobile);
  } catch (err) {
    console.error('❌ Failed to resend OTP');
  }

  const maskedMobile = '******' + mobile.slice(-4);
  return res.render('verify-otp', {
    message: 'A new OTP has been sent!',
    mobile: maskedMobile,
    expiryMinutes: OTP_EXPIRY_MINUTES
  });
});

// ==================== HOME / DASHBOARD ====================
app.get('/home', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');
  res.render('home', { user: req.session.user });
});

app.post('/api/user/username', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { username } = req.body;
  if (!username || username.trim().length === 0) {
    return res.status(400).json({ error: 'Username is required' });
  }

  db.query('UPDATE users SET username = ? WHERE id = ?', [username.trim(), req.session.userId], (err, result) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    
    req.session.user.username = username.trim();
    res.json({ success: true, username: username.trim() });
  });
});

// API: Get user's bookings
app.get('/api/my-bookings', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  const query = `
    SELECT b.id, b.from_station, b.to_station, b.journey_date, b.booking_date,
           b.status, b.coach_class, b.total_amount,
           t.train_name, t.train_number
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    WHERE b.user_id = ?
    ORDER BY b.booking_date DESC
    LIMIT 20
  `;

  db.query(query, [req.session.userId], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// API: Cancel a booking
app.post('/api/cancel-booking', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  const { bookingId } = req.body;
  if (!bookingId) return res.status(400).json({ error: 'Booking ID required' });

  // Verify ownership and cancellable status
  db.query(
    "SELECT id, status FROM bookings WHERE id = ? AND user_id = ?",
    [bookingId, req.session.userId],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!results.length) return res.status(404).json({ error: 'Booking not found' });

      const booking = results[0];
      if (booking.status !== 'confirmed' && booking.status !== 'pending') {
        return res.status(400).json({ error: 'This booking cannot be cancelled (status: ' + booking.status + ')' });
      }

      // Free seats
      db.query('DELETE FROM seat_bookings WHERE booking_id = ?', [bookingId], (err) => {
        if (err) console.error('Error freeing seats:', err);

        // Mark as cancelled
        db.query("UPDATE bookings SET status = 'cancelled' WHERE id = ?", [bookingId], (err) => {
          if (err) return res.status(500).json({ error: 'Cancellation failed: ' + err.message });
          console.log('✅ Booking', bookingId, 'cancelled');
          res.json({ success: true });
        });
      });
    }
  );
});

// Get all stations
app.get('/api/stations', (req, res) => {
  const query = 'SELECT DISTINCT UPPER(TRIM(station_name)) as station FROM train_routes ORDER BY station ASC';

  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    const stations = results.map(row => row.station).filter(s => s && s.trim());
    res.json(stations);
  });
});

// Get specific train route
app.get('/api/train-route/:trainId', (req, res) => {
  const { trainId } = req.params;
  const query = `
    SELECT 
      station_order,
      station_name,
      arrival_time,
      departure_time,
      distance_from_start
    FROM train_routes
    WHERE train_id = ?
    ORDER BY station_order ASC
  `;

  db.query(query, [trainId], (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// Search Page
app.get('/search', (req, res) => {
  if (req.session.userId) {
    res.render('search', { user: req.session.user });
  } else {
    res.redirect('/login');
  }
});

// Search Trains - Calculate price ONCE here
app.post('/search-trains', (req, res) => {
  const { from, to, date } = req.body;

  if (!from || !to || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const fromStation = from.trim().toUpperCase();
  const toStation = to.trim().toUpperCase();

  // Filter departed trains if searching for today
  let minDepartureTimeStr = '00:00:00';
  const searchDateObj = new Date(date);
  const todayObj = new Date();
  
  if (
    searchDateObj.getFullYear() === todayObj.getFullYear() &&
    searchDateObj.getMonth() === todayObj.getMonth() &&
    searchDateObj.getDate() === todayObj.getDate()
  ) {
    const hh = String(todayObj.getHours()).padStart(2, '0');
    const mm = String(todayObj.getMinutes()).padStart(2, '0');
    const ss = String(todayObj.getSeconds()).padStart(2, '0');
    minDepartureTimeStr = `${hh}:${mm}:${ss}`;
  }

  const query = `
    SELECT DISTINCT
      t.id,
      t.train_number,
      t.train_name,
      t.base_price,
      t.total_seats,
      r1.station_name as from_station,
      r1.station_order as from_order,
      r1.departure_time as departure_time,
      r1.distance_from_start as from_distance,
      r2.station_name as to_station,
      r2.station_order as to_order,
      r2.arrival_time as arrival_time,
      r2.distance_from_start as to_distance,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id
    JOIN train_routes r2 ON t.id = r2.train_id
    WHERE UPPER(TRIM(r1.station_name)) = ?
    AND UPPER(TRIM(r2.station_name)) = ?
    AND r1.station_order < r2.station_order
    AND r1.departure_time >= ?
    ORDER BY r1.departure_time
  `;

  db.query(query, [fromStation, toStation, minDepartureTimeStr], (err, trains) => {
    if (err) {
      console.log('Search error:', err);
      return res.status(500).json({ error: err.message });
    }

    if (trains.length === 0) {
      return res.json([]);
    }

    let processed = 0;
    const results = [];

    trains.forEach(train => {
      const coachQuery = `
        SELECT 
          s.coach_class,
          COUNT(DISTINCT s.id) as total_seats,
          s.price as base_seat_price,
          COUNT(DISTINCT CASE 
            WHEN NOT EXISTS (
              SELECT 1 FROM seat_bookings sb
              JOIN bookings b ON sb.booking_id = b.id
              WHERE sb.seat_id = s.id
              AND b.journey_date = ?
              AND NOT (sb.to_station_order <= ? OR sb.from_station_order >= ?)
            ) THEN s.id 
          END) as available_seats
        FROM seats s
        WHERE s.train_id = ?
        GROUP BY s.coach_class, s.price
        ORDER BY FIELD(s.coach_class, '1AC', '2AC', '3AC', 'SL', 'General')
      `;

      db.query(coachQuery, [date, train.from_order, train.to_order, train.id], (err, coachResults) => {
        if (!err) {
          // ✅ Calculate duration with distance for better accuracy
          train.duration = calculateDuration(train.departure_time, train.arrival_time, train.distance);

          // ✅ NEW: Calculate arrival date for multi-day journeys
          train.arrival_date = calculateArrivalDate(date, train.departure_time, train.arrival_time, train.distance);

          // ✅ NEW: Flag for multi-day journeys
          train.isMultiDay = train.arrival_date !== date;

          // ✅ NEW: Calculate how many days later arrival is
          if (train.isMultiDay) {
            const depDate = new Date(date);
            const arrDate = new Date(train.arrival_date);
            train.daysLater = Math.floor((arrDate - depDate) / (1000 * 60 * 60 * 24));
          }

          // Calculate THE price that will be used everywhere
          train.classes = coachResults.map(coach => {
            const bookedSeats = coach.total_seats - coach.available_seats;
            const dynamicPrice = calculateDynamicPrice(
              coach.coach_class,
              bookedSeats,
              coach.total_seats,
              date,
              train.distance
            );

            return {
              coach_class: coach.coach_class,
              total_seats: coach.total_seats,
              available_seats: coach.available_seats,
              price: dynamicPrice  // THIS price is used throughout the system
            };
          });

          results.push(train);
        }

        processed++;
        if (processed === trains.length) {
          res.json(results);
        }
      });
    });
  });
});

// Seats Page - Accept and USE the price from URL
app.get('/seats/:trainId/:date/:fromStation/:toStation/:coachClass/:price?', (req, res) => {
  if (!req.session.userId) {
    return res.redirect('/login');
  }

  const { trainId, date, fromStation, toStation, coachClass, price } = req.params;
  const selectedClass = coachClass || 'SL';

  const trainQuery = `
    SELECT t.*, 
      r1.station_order as from_order, r1.departure_time,
      r2.station_order as to_order, r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id AND UPPER(TRIM(r1.station_name)) = ?
    JOIN train_routes r2 ON t.id = r2.train_id AND UPPER(TRIM(r2.station_name)) = ?
    WHERE t.id = ?
  `;

  db.query(trainQuery, [fromStation.toUpperCase(), toStation.toUpperCase(), trainId], (err, trainResults) => {
    if (err || !trainResults.length) {
      return res.status(404).send('Train not found');
    }

    const train = trainResults[0];

    const seatsQuery = `
      SELECT * FROM seats 
      WHERE train_id = ? 
      AND coach_class = ?
      ORDER BY seat_number
    `;

    db.query(seatsQuery, [trainId, selectedClass], (err, seats) => {
      if (err) {
        return res.status(500).send('Database error');
      }

      if (seats.length === 0) {
        return res.status(404).send('No seats found for this coach class');
      }

      let checkedSeats = 0;
      seats.forEach((seat, index) => {
        const checkQuery = `
          SELECT COUNT(*) as conflicts 
          FROM seat_bookings sb
          JOIN bookings b ON sb.booking_id = b.id
          WHERE sb.seat_id = ? 
          AND b.journey_date = ?
          AND NOT (sb.to_station_order <= ? OR sb.from_station_order >= ?)
        `;

        db.query(checkQuery, [seat.id, date, train.from_order, train.to_order], (err, results) => {
          seats[index].is_booked = (results && results[0].conflicts > 0);
          checkedSeats++;

          if (checkedSeats === seats.length) {
            // USE THE PRICE FROM URL (calculated on search page)
            if (price) {
              train.price = parseFloat(price);
            } else {
              // Fallback: calculate if price not in URL
              const availableCount = seats.filter(s => !s.is_booked).length;
              const bookedCount = seats.length - availableCount;
              train.price = calculateDynamicPrice(
                seats[0].price,
                bookedCount,
                seats.length,
                date,
                train.distance
              );
            }

            train.selectedClass = selectedClass;

            const classNames = {
              '1AC': 'First AC',
              '2AC': 'Second AC',
              '3AC': 'Third AC',
              'SL': 'Sleeper',
              'General': 'General'
            };
            train.className = classNames[selectedClass] || selectedClass;

            res.render('seats', {
              seats,
              trainId,
              date,
              user: req.session.user,
              train,
              fromStation,
              toStation,
              fromOrder: train.from_order,
              toOrder: train.to_order,
              coachClass: selectedClass
            });
          }
        });
      });
    });
  });
});

// Book Seats - Use the price sent from frontend
app.post('/book-seats', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const {
    seatIds,
    trainId,
    date,
    fromStation,
    toStation,
    fromOrder,
    toOrder,
    coachClass,
    pricePerSeat
  } = req.body;

  const userId = req.session.userId;

  if (!seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
    return res.status(400).json({ error: 'No seats selected' });
  }

  const totalAmount = pricePerSeat * seatIds.length;

  const bookingQuery = `
    INSERT INTO bookings (
      user_id, train_id, from_station, to_station,
      from_station_order, to_station_order,
      coach_class, booking_date, journey_date,
      status, total_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?)
  `;

  const params = [
    userId,
    trainId,
    fromStation,
    toStation,
    fromOrder,
    toOrder,
    coachClass,
    date,
    'pending',
    totalAmount
  ];

  db.query(bookingQuery, params, (err, result) => {
    if (err) {
      console.error('Booking error:', err);
      return res.status(500).json({ error: 'Booking failed. Check console for details.' });
    }

    const bookingId = result.insertId;

    let inserted = 0;
    seatIds.forEach(seatId => {
      const seatBookingQuery = `
        INSERT INTO seat_bookings (seat_id, booking_id, from_station_order, to_station_order)
        VALUES (?, ?, ?, ?)
      `;
      db.query(seatBookingQuery, [seatId, bookingId, fromOrder, toOrder], (err) => {
        if (err) {
          console.error('Seat booking error:', err);
        }
        inserted++;
        if (inserted === seatIds.length) {
          // ✅ Redirect to passenger details page
          return res.json({ bookingId, redirect: `/passenger-details/${bookingId}` });
        }
      });
    });
  });
}); // ✅ make sure this closing brace exists


// Payment - Display the stored amount
app.get('/payment/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');

  const { bookingId } = req.params;
  const query = `
    SELECT 
      b.*,
      t.train_name,
      t.train_number
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    WHERE b.id = ? AND b.user_id = ?
  `;

  db.query(query, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) {
      return res.status(404).send('Booking not found');
    }

    const booking = results[0];

    res.render('payment', {
      bookingId,
      user: req.session.user,
      totalAmount: booking.total_amount,
      baseAmount: booking.base_amount || 0,
      mealAmount: booking.meal_amount || 0,
      gstAmount: booking.gst_amount || 0,
      coachClass: booking.coach_class,
      trainName: booking.train_name,
      trainNumber: booking.train_number
    });
  });
});

// REPLACE the /process-payment route in server.js with this:

app.post('/process-payment', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { bookingId, paymentMethod, amount } = req.body;

  console.log('\n💳 Processing payment...');
  console.log('   Booking ID:', bookingId);
  console.log('   Method:', paymentMethod);
  console.log('   Amount: ₹', amount);

  const checkTableQuery = "SHOW COLUMNS FROM payments";

  db.query(checkTableQuery, (err, columns) => {
    if (err) {
      console.error('❌ Error checking table structure:', err);
      return res.status(500).json({ error: 'Database error' });
    }

    console.log('📋 Payments table columns:', columns.map(c => c.Field).join(', '));

    const hasPaymentDate = columns.some(c => c.Field === 'payment_date');
    const hasCreatedAt = columns.some(c => c.Field === 'created_at');

    let paymentQuery, queryParams;

    if (hasPaymentDate) {
      paymentQuery = `
        INSERT INTO payments (booking_id, payment_method, amount, payment_date, status) 
        VALUES (?, ?, ?, NOW(), 'success')
      `;
      queryParams = [bookingId, paymentMethod, amount];
    } else if (hasCreatedAt) {
      paymentQuery = `
        INSERT INTO payments (booking_id, payment_method, amount, status) 
        VALUES (?, ?, ?, 'success')
      `;
      queryParams = [bookingId, paymentMethod, amount];
    } else {
      paymentQuery = `
        INSERT INTO payments (booking_id, payment_method, amount) 
        VALUES (?, ?, ?)
      `;
      queryParams = [bookingId, paymentMethod, amount];
    }

    db.query(paymentQuery, queryParams, (err, result) => {
      if (err) {
        console.error('❌ Payment insert error:', err);
        return res.status(500).json({ error: 'Payment processing failed: ' + err.message });
      }

      console.log('✅ Payment record created (ID:', result.insertId, ')');

      db.query("SHOW COLUMNS FROM bookings LIKE 'payment_method'", (err, columnCheck) => {
        if (err) {
          console.error('❌ Error checking column:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        let updateQuery, updateParams;

        if (columnCheck.length > 0) {
          updateQuery = `
            UPDATE bookings 
            SET status = 'confirmed', payment_method = ? 
            WHERE id = ? AND user_id = ?
          `;
          updateParams = [paymentMethod, bookingId, req.session.userId];
        } else {
          console.log('⚠️  payment_method column not found, updating status only');
          updateQuery = `
            UPDATE bookings 
            SET status = 'confirmed'
            WHERE id = ? AND user_id = ?
          `;
          updateParams = [bookingId, req.session.userId];
        }

        db.query(updateQuery, updateParams, (err, updateResult) => {
          if (err) {
            console.error('❌ Booking update error:', err);
            return res.status(500).json({ error: 'Booking update failed: ' + err.message });
          }

          if (updateResult.affectedRows === 0) {
            console.error('❌ No booking found to update');
            return res.status(404).json({ error: 'Booking not found or unauthorized' });
          }

          console.log('✅ Booking status updated to confirmed');
          console.log('🎫 Redirecting to confirmation...\n');

          res.json({
            success: true,
            bookingId: bookingId
          });
        }); // <-- closes updateQuery db.query
      }); // <-- closes SHOW COLUMNS FROM bookings db.query
    }); // <-- closes paymentQuery db.query
  }); // <-- closes SHOW COLUMNS FROM payments db.query
}); // <-- closes app.post



// ==================== PASSENGER DETAILS SECTION ====================

// Show passenger details form
app.get('/passenger-details/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');

  const { bookingId } = req.params;

  const bookingQuery = `
    SELECT b.*, t.train_name, t.train_number
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    WHERE b.id = ? AND b.user_id = ?
  `;

  db.query(bookingQuery, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) return res.status(404).send('Booking not found');

    const booking = results[0];

    db.query(`
      SELECT s.id AS seat_id, s.seat_number
      FROM seat_bookings sb
      JOIN seats s ON sb.seat_id = s.id
      WHERE sb.booking_id = ?
    `, [bookingId], (err, seatResults) => {
      if (err) return res.status(500).send('Error loading seats');

      res.render('passenger-details', {
        user: req.session.user,
        train: booking,
        trainId: booking.train_id,
        date: booking.journey_date,
        fromStation: booking.from_station,
        toStation: booking.to_station,
        coachClass: booking.coach_class || 'SL',
        selectedSeats: seatResults.map(s => ({ seat_id: s.seat_id, seat_number: s.seat_number })),
        pricePerSeat: booking.total_amount / seatResults.length,
        bookingId
      });
    });
  });
});

// Save passenger details to DB
// ADD THESE ROUTES TO YOUR server.js FILE

// ==================== PASSENGER DETAILS SECTION ====================

// Show passenger details form after seat selection
app.get('/passenger-details/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');

  const { bookingId } = req.params;

  const bookingQuery = `
    SELECT b.*, t.train_name, t.train_number
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    WHERE b.id = ? AND b.user_id = ?
  `;

  db.query(bookingQuery, [bookingId, req.session.userId], (err, results) => {
    if (err || !results.length) return res.status(404).send('Booking not found');

    const booking = results[0];

    // Get selected seats
    db.query(`
      SELECT s.id AS seat_id, s.seat_number
      FROM seat_bookings sb
      JOIN seats s ON sb.seat_id = s.id
      WHERE sb.booking_id = ?
    `, [bookingId], (err, seatResults) => {
      if (err) return res.status(500).send('Error loading seats');

      res.render('passenger-details', {
        user: req.session.user,
        train: booking,
        trainId: booking.train_id,
        date: booking.journey_date,
        fromStation: booking.from_station,
        toStation: booking.to_station,
        coachClass: booking.coach_class || 'SL',
        selectedSeats: seatResults.map(s => ({ seat_id: s.seat_id, seat_number: s.seat_number })),
        pricePerSeat: booking.total_amount / seatResults.length,
        bookingId
      });
    });
  });
});

// Save passenger details to database
// REPLACE the /save-passenger-details route in server.js with this:

app.post('/save-passenger-details', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { bookingId, passengers } = req.body;

  console.log('📝 Saving passenger details for booking:', bookingId);
  console.log('👥 Number of passengers:', passengers ? passengers.length : 0);

  // Validation
  if (!bookingId) {
    console.log('❌ Missing bookingId');
    return res.status(400).json({ error: 'Booking ID is required' });
  }

  if (!Array.isArray(passengers) || passengers.length === 0) {
    console.log('❌ Invalid passengers data');
    return res.status(400).json({ error: 'At least one passenger is required' });
  }

  // Validate each passenger
  for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    if (!p.seat_id || !p.name || !p.age || !p.gender || !p.id_type || !p.id_number) {
      console.log(`❌ Incomplete data for passenger ${i + 1}:`, p);
      return res.status(400).json({
        error: `Incomplete data for passenger ${i + 1}. Please fill all required fields.`
      });
    }
  }

  // Check if table exists first
  db.query("SHOW TABLES LIKE 'passenger_details'", (err, results) => {
    if (err) {
      console.error('❌ Database error checking table:', err);
      return res.status(500).json({ error: 'Database error: ' + err.message });
    }

    if (results.length === 0) {
      console.error('❌ passenger_details table does not exist!');
      return res.status(500).json({
        error: 'Database table missing. Please run: node checkPassengerTable.js'
      });
    }

    // Prepare insert query
    const insertQuery = `
      INSERT INTO passenger_details
      (booking_id, seat_id, passenger_name, age, gender, berth_preference, meal_preference, id_type, id_number)
      VALUES ?
    `;

    const values = passengers.map(p => [
      parseInt(bookingId),
      parseInt(p.seat_id),
      p.name.trim(),
      parseInt(p.age),
      p.gender,
      p.berth || 'No Preference',
      p.meal || 'None',
      p.id_type,
      p.id_number.trim()
    ]);

    console.log('💾 Inserting passenger data...');

    db.query(insertQuery, [values], (err, result) => {
      if (err) {
        console.error('❌ Database insert error:', err);
        console.error('Query:', insertQuery);
        console.error('Values:', values);
        return res.status(500).json({
          error: 'Failed to save passenger details: ' + err.message
        });
      }

      console.log('✅ Successfully saved', result.affectedRows, 'passenger records');
      res.json({ success: true });
    });
  });
});

// Passenger Details Page
// ADD THESE ROUTES TO YOUR server.js FILE
// Place them after your existing seat selection routes

// Helper function to mask ID numbers
// ============================================
// COMPLETE PASSENGER DETAILS ROUTES
// Add these to your server.js file
// ============================================

// Helper function to mask ID numbers
function maskIdNumber(idType, idNumber) {
  if (!idNumber) return 'XXXX';

  const cleanId = idNumber.toString().replace(/\s/g, '');

  switch (idType) {
    case 'Aadhar':
      if (cleanId.length >= 12) {
        return 'XXXX-XXXX-' + cleanId.slice(-4);
      }
      return 'XXXX-XXXX-' + cleanId.slice(-4).padStart(4, 'X');

    case 'PAN':
      if (cleanId.length >= 10) {
        return 'XXXXX' + cleanId.slice(-4);
      }
      return 'XXXXX' + cleanId.slice(-4).padStart(4, 'X');

    case 'Passport':
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');

    case 'Voter ID':
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');

    case 'Driving License':
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');

    default:
      return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
  }
}

// ROUTE 1: Show Passenger Details Form
app.get('/passenger-details/:trainId/:date/:fromStation/:toStation/:coachClass/:price/:seatIds', (req, res) => {
  if (!req.session.userId) {
    return res.redirect('/login');
  }

  const { trainId, date, fromStation, toStation, coachClass, price, seatIds } = req.params;
  const { fromOrder, toOrder } = req.query;
  const seatIdArray = seatIds.split(',').map(id => parseInt(id));

  console.log('📝 Loading passenger details form...');
  console.log('   Train ID:', trainId);
  console.log('   Seats:', seatIdArray);
  console.log('   Price:', price);

  const query = `
    SELECT 
      t.id, t.train_number, t.train_name,
      s.id as seat_id,
      s.seat_number,
      s.coach_class,
      r1.station_order as from_order,
      r1.departure_time,
      r2.station_order as to_order,
      r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance
    FROM trains t
    JOIN train_routes r1 ON t.id = r1.train_id AND UPPER(TRIM(r1.station_name)) = ?
    JOIN train_routes r2 ON t.id = r2.train_id AND UPPER(TRIM(r2.station_name)) = ?
    JOIN seats s ON s.train_id = t.id
    WHERE t.id = ?
    AND s.id IN (?)
    ORDER BY s.seat_number
  `;

  db.query(query, [fromStation.toUpperCase(), toStation.toUpperCase(), trainId, seatIdArray], (err, results) => {
    if (err) {
      console.error('❌ Query error:', err);
      return res.status(500).send('Database error: ' + err.message);
    }

    if (!results || results.length === 0) {
      console.error('❌ No results found');
      return res.status(404).send('Train or seats not found');
    }

    const train = results[0];
    const seats = results.map(r => ({
      seat_id: r.seat_id,
      seat_number: r.seat_number,
      coach_class: r.coach_class
    }));

    const pricePerSeat = parseInt(price);
    const totalAmount = pricePerSeat * seats.length;

    console.log('✅ Rendering passenger form:');
    console.log('   Seats:', seats.length);
    console.log('   Price per seat: ₹', pricePerSeat);
    console.log('   Total: ₹', totalAmount);

    res.render('passenger-details', {
      user: req.session.user,
      train: {
        id: train.id,
        train_number: train.train_number,
        train_name: train.train_name,
        departure_time: train.departure_time,
        arrival_time: train.arrival_time,
        distance: train.distance,
        from_order: fromOrder || train.from_order,
        to_order: toOrder || train.to_order
      },
      trainId,
      seats,
      fromStation,
      toStation,
      fromOrder: fromOrder || train.from_order,
      toOrder: toOrder || train.to_order,
      date,
      coachClass,
      price: pricePerSeat,
      totalAmount: totalAmount
    });
  });
});

// ROUTE 2: Submit Passenger Details
// REPLACE the /submit-passenger-details route in server.js with this:

app.post('/submit-passenger-details', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const {
    trainId,
    date,
    fromStation,
    toStation,
    fromOrder,
    toOrder,
    coachClass,
    pricePerSeat,
    baseAmount,      // ✅ Accept from frontend
    mealAmount,      // ✅ Accept from frontend
    gstAmount,       // ✅ Accept from frontend
    totalAmount,     // ✅ Accept from frontend
    passengers
  } = req.body;

  const userId = req.session.userId;

  // Validate passenger array
  if (!passengers || !Array.isArray(passengers) || passengers.length === 0) {
    return res.status(400).json({ error: 'No passenger details provided' });
  }

  for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    if (!p.seatId || !p.name || !p.age || !p.gender || !p.idType || !p.idNumber) {
      return res.status(400).json({ error: `Incomplete data for passenger ${i + 1}` });
    }
  }

  // ✅ SERVER-SIDE VALIDATION (recalculate to verify)
  const mealPrices = { "Vegetarian": 100, "Non-Vegetarian": 150, "Jain": 120, "None": 0 };

  let serverMealTotal = 0;
  passengers.forEach(p => {
    serverMealTotal += mealPrices[p.mealPreference || 'None'] || 0;
  });

  const serverBaseAmount = Number((pricePerSeat * passengers.length).toFixed(2));
  const AC_CLASSES = ['1AC', '2AC', '3AC'];
  const gstRate = AC_CLASSES.includes(coachClass) ? 0.05 : 0;
  const serverGstAmount = Number(((serverBaseAmount + serverMealTotal) * gstRate).toFixed(2));
  const serverTotalAmount = Number((serverBaseAmount + serverMealTotal + serverGstAmount).toFixed(2));

  console.log("\n💰 Amount Verification:");
  console.log("   Client sent:");
  console.log("     Base:", baseAmount);
  console.log("     Meals:", mealAmount);
  console.log("     GST:", gstAmount);
  console.log("     Total:", totalAmount);
  console.log("\n   Server calculated:");
  console.log("     Base:", serverBaseAmount);
  console.log("     Meals:", serverMealTotal);
  console.log("     GST:", serverGstAmount);
  console.log("     Total:", serverTotalAmount);

  // ✅ Verify amounts match (allow 1 paisa tolerance for floating point)
  const tolerance = 0.01;
  if (Math.abs(serverTotalAmount - totalAmount) > tolerance) {
    console.error("❌ Amount mismatch detected!");
    return res.status(400).json({
      error: `Amount mismatch: ${serverTotalAmount} vs ${totalAmount}. Please refresh and try again.`
    });
  }

  console.log("✅ Amounts verified successfully!");

  // --- START TRANSACTION ---
  db.beginTransaction(async (err) => {
    if (err) return res.status(500).json({ error: 'Transaction start failed: ' + err.message });

    try {
      // ✅ Insert booking with verified amounts
      const bookingResult = await new Promise((resolve, reject) => {
        const query = `
          INSERT INTO bookings (
            user_id, train_id, from_station, to_station, 
            from_station_order, to_station_order, coach_class,
            booking_date, journey_date, status, 
            total_amount, base_amount, meal_amount, gst_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, 'pending', ?, ?, ?, ?)
        `;
        db.query(query, [
          userId, trainId, fromStation, toStation,
          fromOrder, toOrder, coachClass, date,
          serverTotalAmount,  // ✅ Use server-verified amount
          serverBaseAmount,
          serverMealTotal,
          serverGstAmount
        ], (err, result) => err ? reject(err) : resolve(result));
      });

      const bookingId = bookingResult.insertId;
      console.log("✅ Booking created:", bookingId);

      // Insert seat bookings and passenger details
      for (const p of passengers) {
        // Seat booking
        await new Promise((resolve, reject) => {
          db.query(
            'INSERT INTO seat_bookings (seat_id, booking_id, from_station_order, to_station_order) VALUES (?, ?, ?, ?)',
            [p.seatId, bookingId, fromOrder, toOrder],
            (err) => err ? reject(err) : resolve()
          );
        });

        // Passenger details
        await new Promise((resolve, reject) => {
          db.query(
            `INSERT INTO passenger_details
            (booking_id, seat_id, passenger_name, age, gender, berth_preference, meal_preference, id_type, id_number)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              bookingId,
              p.seatId,
              p.name.trim(),
              parseInt(p.age),
              p.gender,
              p.berthPreference || 'No Preference',
              p.mealPreference || 'None',
              p.idType,
              p.idNumber.trim()
            ],
            (err) => err ? reject(err) : resolve()
          );
        });
      }

      // Commit transaction
      db.commit((err) => {
        if (err) throw err;
        console.log('✅ Transaction completed. Booking ID:', bookingId);
        console.log('🎫 Total Amount: ₹', serverTotalAmount, '\n');
        res.json({ success: true, bookingId });
      });

    } catch (err) {
      // Rollback on error
      db.rollback(() => {
        console.error('❌ Transaction rolled back:', err);
        res.status(500).json({ error: 'Booking failed: ' + err.message });
      });
    }
  });
});



// ROUTE 3: Enhanced Confirmation with Boarding Pass
app.get('/confirmation/:bookingId', (req, res) => {
  if (!req.session.userId) return res.redirect('/login');

  const { bookingId } = req.params;

  console.log('\n🎫 Loading confirmation for booking:', bookingId);

  // Get booking details with amounts
  const bookingQuery = `
    SELECT 
      b.*,
      t.train_name,
      t.train_number,
      r1.departure_time,
      r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance,
      r1.distance_from_start as from_dist,
      pay.payment_method
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    JOIN train_routes r1 ON t.id = r1.train_id AND r1.station_order = b.from_station_order
    JOIN train_routes r2 ON t.id = r2.train_id AND r2.station_order = b.to_station_order
    LEFT JOIN payments pay ON pay.booking_id = b.id
    WHERE b.id = ? AND b.user_id = ?
  `;

  db.query(bookingQuery, [bookingId, req.session.userId], (err, bookingResults) => {
    if (err) {
      console.error('❌ Booking query error:', err);
      return res.status(500).send('Database error');
    }

    if (!bookingResults || bookingResults.length === 0) {
      console.error('❌ Booking not found');
      return res.status(404).send('Booking not found');
    }

    const bookingData = bookingResults[0];

    // Calculate arrival date for multi-day journeys
    const arrivalDate = calculateArrivalDate(
      bookingData.journey_date,
      bookingData.departure_time,
      bookingData.arrival_time,
      bookingData.distance
    );

    const booking = {
      id: bookingData.id,
      booking_date: bookingData.booking_date,
      journey_date: bookingData.journey_date,
      arrival_date: arrivalDate,
      status: bookingData.status,
      coach_class: bookingData.coach_class,
      train_name: bookingData.train_name,
      train_number: bookingData.train_number,
      source: bookingData.from_station,
      destination: bookingData.to_station,
      departure_time: bookingData.departure_time,
      arrival_time: bookingData.arrival_time,
      distance: bookingData.distance,

      // ✅ Use exact amounts from database
      base_amount: parseFloat(bookingData.base_amount || 0).toFixed(2),
      meal_amount: parseFloat(bookingData.meal_amount || 0).toFixed(2),
      gst_amount: parseFloat(bookingData.gst_amount || 0).toFixed(2),
      amount: parseFloat(bookingData.total_amount || 0).toFixed(2),

      payment_method: bookingData.payment_method || 'N/A',
      train_id: bookingData.train_id,
      from_station_order: bookingData.from_station_order,
      to_station_order: bookingData.to_station_order,
      from_dist: bookingData.from_dist || 0
    };

    console.log('💰 Booking amounts:');
    console.log('   Base: ₹', booking.base_amount);
    console.log('   Meals: ₹', booking.meal_amount);
    console.log('   GST: ₹', booking.gst_amount);
    console.log('   Total: ₹', booking.amount);

    // Get passenger details
    const passengerQuery = `
      SELECT 
        pd.passenger_name,
        pd.age,
        pd.gender,
        pd.berth_preference,
        pd.meal_preference,
        pd.id_type,
        pd.id_number,
        s.seat_number,
        s.coach_class
      FROM passenger_details pd
      JOIN seats s ON pd.seat_id = s.id
      WHERE pd.booking_id = ?
      ORDER BY s.seat_number
    `;

    db.query(passengerQuery, [bookingId], (err, passengerResults) => {
      if (err) {
        console.error('❌ Passenger query error:', err);
        return res.status(500).send('Error loading passengers');
      }

      function maskIdNumber(idType, idNumber) {
        if (!idNumber) return 'XXXX';
        const cleanId = idNumber.toString().replace(/\s/g, '');

        switch (idType) {
          case 'Aadhar':
            return 'XXXX-XXXX-' + cleanId.slice(-4).padStart(4, 'X');
          case 'PAN':
            return 'XXXXX' + cleanId.slice(-4).padStart(4, 'X');
          default:
            return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
        }
      }

      const passengers = (passengerResults || []).map(p => ({
        passenger_name: p.passenger_name,
        age: p.age,
        gender: p.gender,
        berth_preference: p.berth_preference,
        meal_preference: p.meal_preference,
        id_type: p.id_type,
        id_masked: maskIdNumber(p.id_type, p.id_number),
        seat_number: p.seat_number,
        coach_class: p.coach_class
      }));

      console.log('✅ Passengers loaded:', passengers.length);
      console.log('📄 Rendering confirmation page\n');

      res.render('confirmation', {
        booking,
        passengers,
        user: req.session.user
      });
    });
  });
});

// ==================== PUBLIC E-TICKET ROUTE ====================
app.get('/e-ticket/:bookingId', (req, res) => {
  const { bookingId } = req.params;

  console.log('\\n🎫 Loading public e-ticket for booking:', bookingId);

  // Get booking details with amounts
  const bookingQuery = `
    SELECT 
      b.*,
      t.train_name,
      t.train_number,
      r1.departure_time,
      r2.arrival_time,
      (r2.distance_from_start - r1.distance_from_start) as distance,
      r1.distance_from_start as from_dist,   // ← ADD THIS
      pay.payment_method
    FROM bookings b
    JOIN trains t ON b.train_id = t.id
    JOIN train_routes r1 ON t.id = r1.train_id AND r1.station_order = b.from_station_order
    JOIN train_routes r2 ON t.id = r2.train_id AND r2.station_order = b.to_station_order
    LEFT JOIN payments pay ON pay.booking_id = b.id
    WHERE b.id = ?
  `;

  db.query(bookingQuery, [bookingId], (err, bookingResults) => {
    if (err) {
      console.error('❌ Booking query error:', err);
      return res.status(500).send('Database error');
    }

    if (!bookingResults || bookingResults.length === 0) {
      console.error('❌ Booking not found');
      return res.status(404).send('Booking not found');
    }

    const bookingData = bookingResults[0];

    // Calculate arrival date for multi-day journeys
    const arrivalDate = calculateArrivalDate(
      bookingData.journey_date,
      bookingData.departure_time,
      bookingData.arrival_time,
      bookingData.distance
    );

    const booking = {
      id: bookingData.id,
      booking_date: bookingData.booking_date,
      journey_date: bookingData.journey_date,
      arrival_date: arrivalDate,
      status: bookingData.status,
      coach_class: bookingData.coach_class,
      train_name: bookingData.train_name,
      train_number: bookingData.train_number,
      source: bookingData.from_station,
      destination: bookingData.to_station,
      departure_time: bookingData.departure_time,
      arrival_time: bookingData.arrival_time,
      distance: bookingData.distance,
      base_amount: parseFloat(bookingData.base_amount || 0).toFixed(2),
      meal_amount: parseFloat(bookingData.meal_amount || 0).toFixed(2),
      gst_amount: parseFloat(bookingData.gst_amount || 0).toFixed(2),
      amount: parseFloat(bookingData.total_amount || 0).toFixed(2),
      payment_method: bookingData.payment_method || 'N/A',
      train_id: bookingData.train_id,              // ← ADD THESE
      from_station_order: bookingData.from_station_order,
      to_station_order: bookingData.to_station_order,
      from_dist: bookingData.from_dist || 0
    };

    // Get passenger details
    const passengerQuery = `
      SELECT 
        pd.passenger_name,
        pd.age,
        pd.gender,
        pd.berth_preference,
        pd.meal_preference,
        pd.id_type,
        pd.id_number,
        s.seat_number,
        s.coach_class
      FROM passenger_details pd
      JOIN seats s ON pd.seat_id = s.id
      WHERE pd.booking_id = ?
      ORDER BY s.seat_number
    `;

    db.query(passengerQuery, [bookingId], (err, passengerResults) => {
      if (err) {
        console.error('❌ Passenger query error:', err);
        return res.status(500).send('Error loading passengers');
      }

      function maskIdNumber(idType, idNumber) {
        if (!idNumber) return 'XXXX';
        const cleanId = idNumber.toString().replace(/\\s/g, '');
        switch (idType) {
          case 'Aadhar': return 'XXXX-XXXX-' + cleanId.slice(-4).padStart(4, 'X');
          case 'PAN': return 'XXXXX' + cleanId.slice(-4).padStart(4, 'X');
          default: return 'XXXX' + cleanId.slice(-4).padStart(4, 'X');
        }
      }

      const passengers = (passengerResults || []).map(p => ({
        passenger_name: p.passenger_name,
        age: p.age,
        gender: p.gender,
        berth_preference: p.berth_preference,
        meal_preference: p.meal_preference,
        id_type: p.id_type,
        id_masked: maskIdNumber(p.id_type, p.id_number),
        seat_number: p.seat_number,
        coach_class: p.coach_class
      }));

      // Render the same template, but with isPublic true and mock user
      res.render('confirmation', {
        booking,
        passengers,
        user: { username: 'Guest', email: 'guest@railbook' },
        isPublic: true
      });
    });
  });
});
// Logout
app.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.send(err);
    res.redirect('/');
  });
});


// ==================== CHATBOT ROUTE ====================
const { handleChatbot } = require('./chatbot-routes');

app.post('/api/chatbot', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  handleChatbot(req, res, db);
});

// ==================== INTERMEDIATE STATIONS API ====================
app.get('/api/intermediate-stations', (req, res) => {
  const { train_id, from_order, to_order } = req.query;
  if (!train_id || !from_order || !to_order)
    return res.status(400).json({ error: 'Missing parameters' });

  const query = `
    SELECT station_name, station_order, distance_from_start
    FROM train_routes
    WHERE train_id = ?
      AND station_order > ?
      AND station_order <= ?
    ORDER BY station_order ASC
  `;
  db.query(query, [train_id, from_order, to_order], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

app.use((req, res) => {
  res.status(404).send('Page not found');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
  console.log(`Visit http://localhost:${PORT} to access the application`);
});
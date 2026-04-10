Software Requirements Specification
for Railway Management System (RailBook)
Version 1.0 approved Prepared by Developer Team RailBook Systems April 10, 2026

Copyright © 1999 by Karl E. Wiegers. Permission is granted to use, modify, and distribute this document.

Table of Contents
Introduction 1.1 Purpose 1.2 Document Conventions 1.3 Intended Audience and Reading Suggestions 1.4 Product Scope 1.5 References
Overall Description 2.1 Product Perspective 2.2 Product Functions 2.3 User Classes and Characteristics 2.4 Operating Environment 2.5 Design and Implementation Constraints 2.6 User Documentation 2.7 Assumptions and Dependencies
External Interface Requirements 3.1 User Interfaces 3.2 Hardware Interfaces 3.3 Software Interfaces 3.4 Communications Interfaces
System Features 4.1 User Authentication & Security 4.2 Train Search and Dynamic Pricing 4.3 Seat Booking & Digital Ticketing 4.4 Passenger Profile Dashboard 4.5 AI Chatbot Assistance
Other Nonfunctional Requirements 5.1 Performance Requirements 5.2 Safety Requirements 5.3 Security Requirements 5.4 Software Quality Attributes 5.5 Business Rules
Other Requirements
Appendix A: Glossary
Appendix B: Analysis Models
Appendix C: To Be Determined List
Revision History
Name	Date	Reason For Changes	Version
Initial Draft	April 10, 2026	Initial creation per IEEE/Wiegers format	1.0
1. Introduction
1.1 Purpose
This document specifies the software requirements for the Railway Management System (RailBook), Release 1.0. It covers the complete scope of the web-based booking platform including searching, securing seats, user profile management, and payment handling.

1.2 Document Conventions
All high-level requirements are inherited by their detailed subdivisions. Important constraints and security protocols are highlighted where critical.

1.3 Intended Audience and Reading Suggestions
This document is intended for:

Developers: For architectural and functional baseline. (Focus on sections 3, 4, and 5)
Project Managers & Stakeholders: To understand project scope and functional boundaries. (Focus on sections 1 and 2)
Testers: As a baseline to write validation scenarios.
1.4 Product Scope
RailBook is a modern web-based platform that allows commuters to securely register, search trains, view accurate timelines including multi-day durations, book dynamic-priced tickets graphically, and save up to 10 frequent co-passengers. The primary business goal ensures ticket purchases are intuitive and look premium (utilizing Glassmorphism aesthetics) while deterring spam accounts through immediate Email-OTP verifications.

1.5 References
Node.js Documentation
Express.js API Guidelines
RailBook Design Architecture Notes (Internal)
2. Overall Description
2.1 Product Perspective
RailBook is a new, self-contained product replacing older, monolithic, non-responsive booking portals. It functions strictly over the internet as a client-server architecture with a centralized MySQL database handling transaction consistency.

2.2 Product Functions
User registration and login (Email + OTP verification).
Train lookup across various dates and stations.
Interactive seat mapping and dynamic ticket pricing.
Dashboard for passenger profile management.
Digital ticket generation (Boarding pass format).
Automated cleanup of abandoned bookings.
2.3 User Classes and Characteristics
Standard Commuter: Travels occasionally. Might need simple, guided UI flows.
Frequent Traveler: Highly experienced. Utilizes saved passenger lists to accelerate booking logic.
Administrator/System: Background maintenance processes clearing dead reservations.
2.4 Operating Environment
Server Platform: Node.js utilizing Express, hosted on a standard cloud container environments.
Database: MySQL 8.x
Client: Cross-platform web browsers (Chrome, Firefox, Safari, Edge) supporting modern CSS3 and ES6 JavaScript natively.
2.5 Design and Implementation Constraints
The UI strictly implements Glassmorphism standard themes and cannot deviate towards flat or default HTML coloring.
Email verification heavily relies on third-party Nodemailer/Gmail availability.
A user account is hard-capped structurally to safely manage a maximum of 10 saved passengers.
2.6 User Documentation
The platform includes an integrated AI Chatbot that serves as an interactive manual.
2.7 Assumptions and Dependencies
It is assumed that users have valid email addresses to receive OTP codes.
Relies smoothly on third-party APIs (LLMs) for the chatbot to function.
3. External Interface Requirements
3.1 User Interfaces
The system is built as responsive webpages. It features:

Standardized navigation elements using custom Usernames.
A glass-frosted aesthetic pane over high-resolution imagery.
Informative error toasts instead of native browser popups.
3.2 Hardware Interfaces
No specific custom hardware required besides standard network interface controllers linking server nodes to the global internet.

3.3 Software Interfaces
MySQL Database: Uses standard TCP connection over port 3306 for SQL transactions.
OpenAI / Anthropic APIs: Communicates outward via REST / HTTP requests for Chatbot generation protocols.
3.4 Communications Interfaces
Uses HTTPS protocol securely encapsulating traffic.
Outbound SMTP connections are required directly via integrated Nodemailer to dispatch authentication OTP emails seamlessly.
4. System Features
4.1 User Authentication & Security
4.1.1 Description and Priority
Priority: High Handling secure account generation and logins to prevent fake bookings.

4.1.2 Stimulus/Response Sequences
User Action: Enters email/password on login screen.
System Response: Validates hash. Dispatches 6-digit OTP code to the email gracefully and prompts a new input field.
User Action: Inputs OTP.
System Response: Complete login session injection.
4.1.3 Functional Requirements
REQ-1: The system must reject passwords under 6 characters.
REQ-2: An OTP generated must strictly expire after exactly 5 minutes.
REQ-3: Registration must halt if an Email already exists in users schema.
4.2 Train Search and Dynamic Pricing
4.2.1 Description and Priority
Priority: High The ability to query routing information properly and compute responsive ticket costs.

4.2.2 Stimulus/Response Sequences
User Action: Submits Search via form input for 'From', 'To', and 'Date'.
System Response: Displays filtered trains.
User Action: Selects 'Check Availability' for Class 2AC.
System Response: Returns calculated total fare encompassing base distance formula, occupancy markup, and fixed 5% GST logic.
4.2.3 Functional Requirements
REQ-4: Multi-day differences in departure/arrival timestamps MUST be properly recognized without causing arithmetic faults.
REQ-5: Fares for classes (1AC, 2AC, 3AC) must forcefully include exactly a dynamically calculated 5% GST rate.
4.3 Seat Booking & Digital Ticketing
4.3.1 Description and Priority
Priority: High Allowing actual transactions and final generation of board passes.

4.3.2 Stimulus/Response Sequences
User Action: Finalizes seats on the checkout map, selects saved passengers, clicks 'Pay Now'.
System Response: Saves to seat_bookings and bookings, issuing a pending state flag pending finalized logic. On success, transitions into the custom confirmation Boarding Pass UI.
4.3.3 Functional Requirements
REQ-6: The visual boarding pass generation MUST hide/exclude raw QR codes structurally, emphasizing plain textual reading as designed.
REQ-7: Abandoned sessions idling in 'pending' status longer than 15 minutes MUST be purged.
4.4 Passenger Profile Dashboard
4.4.1 Description and Priority
Priority: Medium Self-service list storage of co-passengers.

4.4.2 Stimulus/Response Sequences
User Action: Clicks "Add Passenger" in the Dashboard.
System Response: Displays form. Disables "Add Passenger" completely if COUNT > 9.
4.4.3 Functional Requirements
REQ-8: The user profile must track and hard-limit precisely 10 extra entries in the passenger_details relationship schema.
4.5 AI Chatbot Assistance
4.4.1 Description and Priority
Priority: Low Integrated context-aware bot.

4.4.2 Stimulus/Response Sequences
User Action: Sends a chat message query.
System Response: Queries external language modeling APIs and streams response into the UI.
4.4.3 Functional Requirements
REQ-9: Must handle connection failures to APIs gracefully without breaking the core application thread.
5. Other Nonfunctional Requirements
5.1 Performance Requirements
Dynamic Fare computation must process locally faster than 100ms.
API fetches for active train schedules must resolve within 2000ms.
5.2 Safety Requirements
Database backups must be taken automatically (via defined system chronograms like 

backup_old_system.sql
).
Purging transactions must utilize accurate timestamp arithmetic (DATE_SUB(NOW(), INTERVAL 15 MINUTE)) to not corrupt successful tickets.
5.3 Security Requirements
Passwords MUST be hashed via bcrypt algorithms.
Plaintext Passwords must never be stored directly in users.password table column.
Session handling must utilize Express-Session randomized cookies securing the userId state safely.
5.4 Software Quality Attributes
Usability: Must be operable entirely without instructions based heavily on visual indicators (dimmed buttons vs active ones).
Maintainability: Clear separation of controllers (e.g. 

chatbot-routes.js
, 

passenger-routes.js
).
5.5 Business Rules
Only authorized logged-in individuals can book seats.
Payments once confirmed finalize seat commitments.
6. Other Requirements
There are no further generalized structural requirements.

Appendix A: Glossary
OTP: One-Time Password.
Glassmorphism: A UI trend utilizing semi-transparent backgrounds with a blur filter to mimic frosted glass.
AC: Air Conditioned coach tier.
Boarding Pass: The stylized modern final ticket screen confirming purchases graphically.
Appendix B: Analysis Models
TBD: State-transition diagrams detailing booking lifecycle from pending -> confirmed/expired.

Appendix C: To Be Determined List
TBD-1: Specific integration logic for actual live payment gateways parsing (Razorpay/Stripe).
TBD-2: SMS-based Fallback architectures if Nodemailer faults out entirely.

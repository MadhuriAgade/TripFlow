-- TripFlow Destination Seed Data for PLACE Entity (Idempotent / Safe to Re-run)
-- Matches the 4-entity ER schema in database/schema.sql (Place_ID, Place_Name, Place_Type, Address)

USE tripflow_db;

-- A. Admin-Preferred Recommended Trip: Manache 5 Ganpati, Pune (Traditional Order 1-5)
INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Kasba Ganpati', 'Religious', '159, Kasba Peth, Pune, Maharashtra 411011, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Kasba Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Tambdi Jogeshwari Ganpati', 'Religious', '33, Budhwar Peth, Pune, Maharashtra 411002, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Tambdi Jogeshwari Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Guruji Talim Ganpati', 'Religious', 'Laxmi Road, Tulshibaug, Budhwar Peth, Pune, Maharashtra 411002, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Guruji Talim Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Tulshibaug Ganpati', 'Religious', 'Tulshibaug Market, Budhwar Peth, Pune, Maharashtra 411002, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Tulshibaug Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Kesariwada Ganpati', 'Religious', '568, Narayan Peth, Kelkar Road, Pune, Maharashtra 411030, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Kesariwada Ganpati');

-- B. Other Popular Pune Destinations
INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Shrimant Dagdusheth Halwai Ganpati', 'Religious', '250, Chhatrapati Shivaji Maharaj Road, Budhwar Peth, Pune, Maharashtra 411002, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Shrimant Dagdusheth Halwai Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Shaniwar Wada', 'Tourist', 'Shaniwar Peth, Pune, Maharashtra 411030, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Shaniwar Wada');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Aga Khan Palace', 'Tourist', 'Nagar Road, Kalyani Nagar, Pune, Maharashtra 411006, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Aga Khan Palace');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Sinhagad Fort', 'Tourist', 'Sinhagad Ghat Road, Thoptewadi, Pune, Maharashtra 411025, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Sinhagad Fort');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Saras Baug', 'Tourist', '2170, Sadashiv Peth, Pune, Maharashtra 411030, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Saras Baug');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Parvati Hill', 'Tourist', 'Parvati Paytha, Pune, Maharashtra 411009, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Parvati Hill');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Chaturshringi Temple', 'Religious', 'Senapati Bapat Road, Gokhalenagar, Pune, Maharashtra 411016, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Chaturshringi Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Pataleshwar Cave Temple', 'Religious', 'Jangali Maharaj Road, Shivajinagar, Pune, Maharashtra 411005, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Pataleshwar Cave Temple');

-- C. Other Maharashtra Destinations
INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Shirdi Sai Baba Temple', 'Religious', 'Shirdi, Ahilyanagar, Maharashtra 423109, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Shirdi Sai Baba Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Trimbakeshwar Temple', 'Religious', 'Trimbak, Nashik, Maharashtra 422212, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Trimbakeshwar Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Ajanta Caves', 'Tourist', 'Ajanta, Chhatrapati Sambhajinagar, Maharashtra 431117, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Ajanta Caves');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Ellora Caves', 'Tourist', 'Ellora, Chhatrapati Sambhajinagar, Maharashtra 431102, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Ellora Caves');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Mahabaleshwar', 'Tourist', 'Mahabaleshwar, Satara, Maharashtra 412806, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Mahabaleshwar');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Lonavala', 'Tourist', 'Lonavala, Maharashtra 410401, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Lonavala');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Raigad Fort', 'Tourist', 'Raigad, Mahad, Maharashtra 402305, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Raigad Fort');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Pandharpur Vitthal Temple', 'Religious', 'Pandharpur, Solapur, Maharashtra 413304, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Pandharpur Vitthal Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Gateway of India', 'Tourist', 'Apollo Bandar, Colaba, Mumbai, Maharashtra 400001, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Gateway of India');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Bhimashankar Temple', 'Religious', 'Bhimashankar, Khed, Maharashtra 410509, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Bhimashankar Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Siddhivinayak Temple', 'Religious', 'Prabhadevi, Mumbai, Maharashtra 400028, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Siddhivinayak Temple');

-- D. All-India Destinations (Starter Catalogue)
INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Taj Mahal', 'Tourist', 'Dharmapuri, Forest Colony, Tajganj, Agra, Uttar Pradesh 282001, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Taj Mahal');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Golden Temple', 'Religious', 'Atta Mandi, Katra Ahluwalia, Amritsar, Punjab 143006, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Golden Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Kashi Vishwanath Temple', 'Religious', 'Lahori Tola, Varanasi, Uttar Pradesh 221001, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Kashi Vishwanath Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Hawa Mahal', 'Tourist', 'Hawa Mahal Rd, Badi Choupad, Jaipur, Rajasthan 302002, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Hawa Mahal');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Tirupati Balaji Temple', 'Religious', 'Tirumala, Tirupati, Andhra Pradesh 517504, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Tirupati Balaji Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address)
SELECT 'Mysore Palace', 'Tourist', 'Sayyaji Rao Rd, Agrahara, Mysuru, Karnataka 570001, India'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Mysore Palace');

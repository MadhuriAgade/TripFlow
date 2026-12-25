-- TripFlow Destination Seed Data for PLACE Entity (Idempotent / Safe to Re-run)
-- Matches the 4-entity ER schema in database/schema.sql (Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude)

USE tripflow;

-- A. Admin-Preferred Recommended Trip: Manache 5 Ganpati, Pune (Traditional Order 1-5)
INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Kasba Ganpati', 'Religious', '159, Kasba Peth, Pune, Maharashtra 411011, India', 18.5190539, 73.8571827
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Kasba Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Tambdi Jogeshwari Ganpati', 'Religious', '33, Budhwar Peth, Pune, Maharashtra 411002, India', 18.5167398, 73.8548818
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Tambdi Jogeshwari Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Guruji Talim Ganpati', 'Religious', 'Laxmi Road, Tulshibaug, Budhwar Peth, Pune, Maharashtra 411002, India', 18.5144979, 73.8536261
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Guruji Talim Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Tulshibaug Ganpati', 'Religious', 'Tulshibaug Market, Budhwar Peth, Pune, Maharashtra 411002, India', 18.5142394, 73.8552997
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Tulshibaug Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Kesariwada Ganpati', 'Religious', '568, Narayan Peth, Kelkar Road, Pune, Maharashtra 411030, India', 18.5161900, 73.8488796
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Kesariwada Ganpati');

-- B. Other Popular Pune Destinations
INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Shrimant Dagdusheth Halwai Ganpati', 'Religious', '250, Chhatrapati Shivaji Maharaj Road, Budhwar Peth, Pune, Maharashtra 411002, India', 18.5164416, 73.8562506
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Shrimant Dagdusheth Halwai Ganpati');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Shaniwar Wada', 'Tourist', 'Shaniwar Peth, Pune, Maharashtra 411030, India', 18.5202134, 73.8551603
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Shaniwar Wada');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Aga Khan Palace', 'Tourist', 'Nagar Road, Kalyani Nagar, Pune, Maharashtra 411006, India', 18.5535472, 73.9020204
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Aga Khan Palace');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Sinhagad Fort', 'Tourist', 'Sinhagad Ghat Road, Thoptewadi, Pune, Maharashtra 411025, India', 18.3656148, 73.7601648
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Sinhagad Fort');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Saras Baug', 'Tourist', '2170, Sadashiv Peth, Pune, Maharashtra 411030, India', 18.5046616, 73.8536438
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Saras Baug');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Parvati Hill', 'Tourist', 'Parvati Paytha, Pune, Maharashtra 411009, India', 18.4925349, 73.8435622
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Parvati Hill');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Chaturshringi Temple', 'Religious', 'Senapati Bapat Road, Gokhalenagar, Pune, Maharashtra 411016, India', 18.5390623, 73.8284031
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Chaturshringi Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Pataleshwar Cave Temple', 'Religious', 'Jangali Maharaj Road, Shivajinagar, Pune, Maharashtra 411005, India', 18.5265438, 73.8505946
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Pataleshwar Cave Temple');

-- C. Other Maharashtra Destinations
INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Shirdi Sai Baba Temple', 'Religious', 'Shirdi, Ahilyanagar, Maharashtra 423109, India', 19.7656265, 74.4765673
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Shirdi Sai Baba Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Trimbakeshwar Temple', 'Religious', 'Trimbak, Nashik, Maharashtra 422212, India', 19.9326711, 73.5318419
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Trimbakeshwar Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Ajanta Caves', 'Tourist', 'Ajanta, Chhatrapati Sambhajinagar, Maharashtra 431117, India', 20.5676663, 75.7184223
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Ajanta Caves');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Ellora Caves', 'Tourist', 'Ellora, Chhatrapati Sambhajinagar, Maharashtra 431102, India', 20.0264571, 75.1764406
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Ellora Caves');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Mahabaleshwar', 'Tourist', 'Mahabaleshwar, Satara, Maharashtra 412806, India', 17.9295674, 73.6489311
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Mahabaleshwar');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Lonavala', 'Tourist', 'Lonavala, Maharashtra 410401, India', 18.7557225, 73.4090768
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Lonavala');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Raigad Fort', 'Tourist', 'Raigad, Mahad, Maharashtra 402305, India', 18.2289621, 73.4380742
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Raigad Fort');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Pandharpur Vitthal Temple', 'Religious', 'Pandharpur, Solapur, Maharashtra 413304, India', 17.6776883, 75.3349986
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Pandharpur Vitthal Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Gateway of India', 'Tourist', 'Apollo Bandar, Colaba, Mumbai, Maharashtra 400001, India', 18.9234338, 72.8338940
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Gateway of India');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Bhimashankar Temple', 'Religious', 'Bhimashankar, Khed, Maharashtra 410509, India', 19.0724211, 73.5356363
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Bhimashankar Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Siddhivinayak Temple', 'Religious', 'Prabhadevi, Mumbai, Maharashtra 400028, India', 19.0167960, 72.8299290
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Siddhivinayak Temple');

-- D. All-India Destinations (Starter Catalogue)
INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Taj Mahal', 'Tourist', 'Dharmapuri, Forest Colony, Tajganj, Agra, Uttar Pradesh 282001, India', 27.1733479, 78.0337248
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Taj Mahal');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Golden Temple', 'Religious', 'Atta Mandi, Katra Ahluwalia, Amritsar, Punjab 143006, India', 31.6215454, 74.8771191
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Golden Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Kashi Vishwanath Temple', 'Religious', 'Lahori Tola, Varanasi, Uttar Pradesh 221001, India', 25.3110641, 83.0108830
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Kashi Vishwanath Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Hawa Mahal', 'Tourist', 'Hawa Mahal Rd, Badi Choupad, Jaipur, Rajasthan 302002, India', 26.9231851, 75.8267817
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Hawa Mahal');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Tirupati Balaji Temple', 'Religious', 'Tirumala, Tirupati, Andhra Pradesh 517504, India', 13.6853486, 79.3501297
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Tirupati Balaji Temple');

INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)
SELECT 'Mysore Palace', 'Tourist', 'Sayyaji Rao Rd, Agrahara, Mysuru, Karnataka 570001, India', 12.3028259, 76.6556596
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM PLACE WHERE Place_Name = 'Mysore Palace');

-- Safe coordinate backfill when PLACE rows were seeded previously without Latitude/Longitude
UPDATE PLACE SET Latitude = 18.5190539, Longitude = 73.8571827 WHERE Place_Name = 'Kasba Ganpati' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5167398, Longitude = 73.8548818 WHERE Place_Name = 'Tambdi Jogeshwari Ganpati' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5144979, Longitude = 73.8536261 WHERE Place_Name = 'Guruji Talim Ganpati' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5142394, Longitude = 73.8552997 WHERE Place_Name = 'Tulshibaug Ganpati' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5161900, Longitude = 73.8488796 WHERE Place_Name = 'Kesariwada Ganpati' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5164416, Longitude = 73.8562506 WHERE Place_Name = 'Shrimant Dagdusheth Halwai Ganpati' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5202134, Longitude = 73.8551603 WHERE Place_Name = 'Shaniwar Wada' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5535472, Longitude = 73.9020204 WHERE Place_Name = 'Aga Khan Palace' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.3656148, Longitude = 73.7601648 WHERE Place_Name = 'Sinhagad Fort' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5046616, Longitude = 73.8536438 WHERE Place_Name = 'Saras Baug' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.4925349, Longitude = 73.8435622 WHERE Place_Name = 'Parvati Hill' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5390623, Longitude = 73.8284031 WHERE Place_Name = 'Chaturshringi Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.5265438, Longitude = 73.8505946 WHERE Place_Name = 'Pataleshwar Cave Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 19.7656265, Longitude = 74.4765673 WHERE Place_Name = 'Shirdi Sai Baba Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 19.9326711, Longitude = 73.5318419 WHERE Place_Name = 'Trimbakeshwar Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 20.5676663, Longitude = 75.7184223 WHERE Place_Name = 'Ajanta Caves' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 20.0264571, Longitude = 75.1764406 WHERE Place_Name = 'Ellora Caves' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 17.9295674, Longitude = 73.6489311 WHERE Place_Name = 'Mahabaleshwar' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.7557225, Longitude = 73.4090768 WHERE Place_Name = 'Lonavala' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.2289621, Longitude = 73.4380742 WHERE Place_Name = 'Raigad Fort' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 17.6776883, Longitude = 75.3349986 WHERE Place_Name = 'Pandharpur Vitthal Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 18.9234338, Longitude = 72.8338940 WHERE Place_Name = 'Gateway of India' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 19.0724211, Longitude = 73.5356363 WHERE Place_Name = 'Bhimashankar Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 19.0167960, Longitude = 72.8299290 WHERE Place_Name = 'Siddhivinayak Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 27.1733479, Longitude = 78.0337248 WHERE Place_Name = 'Taj Mahal' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 31.6215454, Longitude = 74.8771191 WHERE Place_Name = 'Golden Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 25.3110641, Longitude = 83.0108830 WHERE Place_Name = 'Kashi Vishwanath Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 26.9231851, Longitude = 75.8267817 WHERE Place_Name = 'Hawa Mahal' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 13.6853486, Longitude = 79.3501297 WHERE Place_Name = 'Tirupati Balaji Temple' AND (Latitude IS NULL OR Longitude IS NULL);
UPDATE PLACE SET Latitude = 12.3028259, Longitude = 76.6556596 WHERE Place_Name = 'Mysore Palace' AND (Latitude IS NULL OR Longitude IS NULL);

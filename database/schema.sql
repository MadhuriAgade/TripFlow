-- TripFlow Database Schema (MySQL 8.0)
-- Strictly 4 ER entities: USER, PLACE, TRIP, TRIP_PLACE

CREATE DATABASE IF NOT EXISTS tripflow;
USE tripflow;

-- 1. USER
CREATE TABLE IF NOT EXISTS `USER` (
  User_ID INT AUTO_INCREMENT PRIMARY KEY,
  Name VARCHAR(100) NOT NULL,
  Phone_Number VARCHAR(15) NOT NULL UNIQUE,
  Password_Hash VARCHAR(255) NOT NULL,
  Role ENUM('User', 'Admin') NOT NULL DEFAULT 'User'
);

-- 2. PLACE
CREATE TABLE IF NOT EXISTS PLACE (
  Place_ID INT AUTO_INCREMENT PRIMARY KEY,
  Place_Name VARCHAR(150) NOT NULL,
  Place_Type ENUM('Tourist', 'Religious') NOT NULL,
  Address VARCHAR(255) NOT NULL,
  Latitude DECIMAL(10, 7) NULL,
  Longitude DECIMAL(10, 7) NULL
);

-- 3. TRIP
CREATE TABLE IF NOT EXISTS TRIP (
  Trip_ID INT AUTO_INCREMENT PRIMARY KEY,
  User_ID INT NOT NULL,
  Starting_Location VARCHAR(255) NOT NULL,
  Trip_Status ENUM('Upcoming', 'In_Progress', 'Completed') NOT NULL DEFAULT 'Upcoming',
  Total_Distance_Km DECIMAL(8, 2) NOT NULL,
  Estimated_Time VARCHAR(50) NOT NULL,
  Created_At TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  Completed_At TIMESTAMP NULL,
  App_Rating TINYINT NULL,
  Rated_At TIMESTAMP NULL,
  CONSTRAINT chk_trip_app_rating
    CHECK (App_Rating IS NULL OR App_Rating BETWEEN 1 AND 5),
  CONSTRAINT fk_trip_user
    FOREIGN KEY (User_ID) REFERENCES `USER`(User_ID)
    ON DELETE CASCADE
);

-- 4. TRIP_PLACE
CREATE TABLE IF NOT EXISTS TRIP_PLACE (
  Trip_Place_ID INT AUTO_INCREMENT PRIMARY KEY,
  Trip_ID INT NOT NULL,
  Place_ID INT NOT NULL,
  Stop_Order INT NOT NULL,
  Distance_From_Previous_Stop DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  Stop_Status ENUM('Pending', 'Arrived') NOT NULL DEFAULT 'Pending',
  Arrived_At TIMESTAMP NULL,
  CONSTRAINT uq_trip_place_pair
    UNIQUE (Trip_ID, Place_ID),
  CONSTRAINT uq_trip_stop_order
    UNIQUE (Trip_ID, Stop_Order),
  CONSTRAINT fk_trip_place_trip
    FOREIGN KEY (Trip_ID) REFERENCES TRIP(Trip_ID)
    ON DELETE CASCADE,
  CONSTRAINT fk_trip_place_place
    FOREIGN KEY (Place_ID) REFERENCES PLACE(Place_ID)
    ON DELETE RESTRICT
);

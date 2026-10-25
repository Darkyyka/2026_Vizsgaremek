-- =============================================================================
-- FlashRescue 0-24 Autómentő és Mentésirányítási Rendszer
-- Szakmai Vizsga 2026 - Vizsgaremek
-- Készítette: Bognár Dávid & Horváth Ádám
-- Adatbázis motor: MySQL 8.0+ / MariaDB 10.5+
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `flashrescue_db`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_hungarian_ci;

USE `flashrescue_db`;

-- -----------------------------------------------------------------------------
-- 1. Tábla: roles (Szerepkörök: Admin vs Diszpécser)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `request_status_logs`;
DROP TABLE IF EXISTS `customer_reviews`;
DROP TABLE IF EXISTS `invoices`;
DROP TABLE IF EXISTS `rescue_requests`;
DROP TABLE IF EXISTS `service_types`;
DROP TABLE IF EXISTS `drivers`;
DROP TABLE IF EXISTS `tow_trucks`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `roles`;

CREATE TABLE `roles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(30) NOT NULL UNIQUE,
  `description` VARCHAR(255) NULL
) ENGINE=InnoDB;

INSERT INTO `roles` (`id`, `name`, `description`) VALUES
(1, 'Admin', 'Rendszeradminisztrátor: teljes jogkör flotta, sofőrök és felhasználók kezelésére'),
(2, 'Dispatcher', 'Mentésirányító diszpécser: mentéskezelés, sofőrkijelölés és státuszállítás');

-- -----------------------------------------------------------------------------
-- 2. Tábla: users (Felhasználói fiókok jelszóhasheléssel)
-- -----------------------------------------------------------------------------
CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `role_id` INT NOT NULL,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(30) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB;

-- Jelszó hashek (demo jelszavak: admin123 és rescue2026 SHA-256)
INSERT INTO `users` (`id`, `role_id`, `username`, `password_hash`, `full_name`, `email`, `phone`, `is_active`) VALUES
(1, 1, 'admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa82280f1a29e6f97', 'Bognár Dávid (Admin)', 'admin@flashrescue.hu', '+36 70 675 1503', 1),
(2, 2, 'diszpecser', 'bf84fbc9da45e2c7a4ec2a66e4a83df6033320f83699b82bf9bfd7f766e63d3e', 'Horváth Ádám (Diszpécser)', 'ugyelet.flashrescue@gmail.com', '+36 70 675 1503', 1);

-- -----------------------------------------------------------------------------
-- 3. Tábla: drivers (Autómentő sofőrök és elérhetőségi állapotuk)
-- -----------------------------------------------------------------------------
CREATE TABLE `drivers` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NULL,
  `full_name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(30) NOT NULL,
  `license_number` VARCHAR(30) NOT NULL,
  `status` ENUM('Szabad', 'Mentésen', 'Szabadságon', 'Betegállományban') NOT NULL DEFAULT 'Szabad',
  `current_lat` DECIMAL(10, 6) NULL,
  `current_lng` DECIMAL(10, 6) NULL,
  `notes` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_drivers_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO `drivers` (`id`, `full_name`, `phone`, `license_number`, `status`, `current_lat`, `current_lng`, `notes`) VALUES
(1, 'Kovács Péter', '+36 30 111 2233', 'BA-992144', 'Mentésen', 46.841700, 16.841600, 'Zalaegerszeg belváros körzet'),
(2, 'Németh Zoltán', '+36 20 444 5566', 'BB-551299', 'Szabad', 46.453200, 16.991200, 'Nagykanizsa bázis'),
(3, 'Szabó Tamás', '+36 70 888 9900', 'BC-883120', 'Szabadságon', 46.768100, 17.247200, 'Szabadságon 2026.11.02-ig'),
(4, 'Tóth Gábor', '+36 30 555 7788', 'BD-331902', 'Betegállományban', 46.790000, 17.180000, 'Hévíz körzet - táppénz');

-- -----------------------------------------------------------------------------
-- 4. Tábla: tow_trucks (Mentőjármű flotta és felszereltség)
-- -----------------------------------------------------------------------------
CREATE TABLE `tow_trucks` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `plate_number` VARCHAR(15) NOT NULL UNIQUE,
  `model` VARCHAR(100) NOT NULL,
  `truck_type` VARCHAR(50) NOT NULL,
  `capacity_kg` INT NOT NULL,
  `readiness_status` ENUM('Aktív', 'Karbantartás alatt', 'Javításra vár') NOT NULL DEFAULT 'Aktív',
  `has_winch` TINYINT(1) NOT NULL DEFAULT 1,
  `has_crane` TINYINT(1) NOT NULL DEFAULT 0,
  `last_maintenance_date` DATE NULL
) ENGINE=InnoDB;

INSERT INTO `tow_trucks` (`id`, `plate_number`, `model`, `truck_type`, `capacity_kg`, `readiness_status`, `has_winch`, `has_crane`, `last_maintenance_date`) VALUES
(1, 'RES-001', 'Mercedes-Benz Atego 1224', 'Hidraulikus platós', 4500, 'Aktív', 1, 0, '2026-03-10'),
(2, 'RES-002', 'Iveco Daily 70C18', 'Platós & Csörlős', 3200, 'Aktív', 1, 0, '2026-02-15'),
(3, 'RES-003', 'MAN TGL 12.250', 'Darus mentőautó', 5000, 'Aktív', 1, 1, '2026-01-20'),
(4, 'RES-004', 'Ford Transit Service 4x4', 'Helyszíni gyorssegély', 1500, 'Karbantartás alatt', 0, 0, '2026-04-01');

-- -----------------------------------------------------------------------------
-- 5. Tábla: service_types (Szolgáltatástípusok és díjszabás)
-- -----------------------------------------------------------------------------
CREATE TABLE `service_types` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `code` VARCHAR(30) NOT NULL UNIQUE,
  `name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(255) NULL,
  `base_price` DECIMAL(10, 2) NOT NULL,
  `km_price` DECIMAL(10, 2) NOT NULL,
  `requires_crane` TINYINT(1) NOT NULL DEFAULT 0,
  `requires_winch` TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB;

INSERT INTO `service_types` (`id`, `code`, `name`, `description`, `base_price`, `km_price`, `requires_crane`, `requires_winch`) VALUES
(1, 'FLATBED_TOW', 'Platós autómentés', 'Személyautók és furgonok lecsúszóplatós szállítása', 22000.00, 450.00, 0, 0),
(2, 'WINCH_RESCUE', 'Árokból mentés & Csörlőzés', 'Hóban, árokban elakadt járművek csörlőzése', 32000.00, 480.00, 0, 1),
(3, 'CRANE_RESCUE', 'Futóműhibás / Darus mentés', 'Kitört kerék, görgős kocsik vagy darus emelés', 45000.00, 550.00, 1, 0),
(4, 'ON_SITE_BATTERY', 'Helyszíni gyorssegély (Bikázás)', '12V/24V booster azonnali indítás', 15000.00, 350.00, 0, 0),
(5, 'ON_SITE_TIRE', 'Helyszíni kerékcsere (Defekt)', 'Pótkerék felszerelése a helyszínen', 16000.00, 350.00, 0, 0);

-- -----------------------------------------------------------------------------
-- 6. Tábla: rescue_requests (Mentési igények és állapotuk)
-- -----------------------------------------------------------------------------
CREATE TABLE `rescue_requests` (
  `id` VARCHAR(15) NOT NULL PRIMARY KEY,
  `client_name` VARCHAR(100) NOT NULL,
  `client_phone` VARCHAR(30) NOT NULL,
  `client_email` VARCHAR(120) NULL,
  `vehicle_type` VARCHAR(50) NOT NULL,
  `vehicle_plate` VARCHAR(15) NOT NULL,
  `problem_type_code` VARCHAR(30) NOT NULL,
  `problem_description` TEXT NULL,
  `pickup_address` VARCHAR(255) NOT NULL,
  `pickup_lat` DECIMAL(10, 6) NOT NULL,
  `pickup_lng` DECIMAL(10, 6) NOT NULL,
  `dropoff_address` VARCHAR(255) NOT NULL,
  `dropoff_lat` DECIMAL(10, 6) NULL,
  `dropoff_lng` DECIMAL(10, 6) NULL,
  `estimated_km` INT NOT NULL DEFAULT 0,
  `estimated_cost` DECIMAL(10, 2) NOT NULL,
  `is_urgent` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('Pending', 'Assigned', 'OnWay', 'OnSite', 'Towing', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  `assigned_driver_id` INT NULL,
  `assigned_truck_id` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `completed_at` DATETIME NULL,
  CONSTRAINT `fk_requests_service` FOREIGN KEY (`problem_type_code`) REFERENCES `service_types` (`code`),
  CONSTRAINT `fk_requests_driver` FOREIGN KEY (`assigned_driver_id`) REFERENCES `drivers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_requests_truck` FOREIGN KEY (`assigned_truck_id`) REFERENCES `tow_trucks` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX `idx_requests_status` ON `rescue_requests` (`status`);
CREATE INDEX `idx_requests_urgent` ON `rescue_requests` (`is_urgent`);

INSERT INTO `rescue_requests` (
  `id`, `client_name`, `client_phone`, `client_email`, `vehicle_type`, `vehicle_plate`,
  `problem_type_code`, `problem_description`, `pickup_address`, `pickup_lat`, `pickup_lng`,
  `dropoff_address`, `estimated_km`, `estimated_cost`, `is_urgent`, `status`, `assigned_driver_id`, `assigned_truck_id`
) VALUES
('REC-8241', 'Kovács Péter', '+36 30 771 2233', 'kovacs.peter@gmail.com', 'Személyautó', 'ABC-123',
 'FLATBED_TOW', 'Motorhiba az M7-esen, nem indul', 'M7 autópálya 172. km, Balatonszentgyörgy', 46.685400, 17.291200,
 '8900 Zalaegerszeg, Zrínyi Miklós u. 12.', 48, 43600.00, 1, 'OnWay', 1, 1),

('REC-9012', 'Nagy Anna', '+36 70 882 1199', 'anna.nagy@freemail.hu', 'SUV / Terepjáró', 'AA-BB-456',
 'WINCH_RESCUE', 'Hóban árokba csúszott a rézsűn', '76-os főút, Hévíz elágazó', 46.791200, 17.185400,
 '8360 Keszthely, Csapás u. 4.', 12, 37760.00, 0, 'Pending', NULL, NULL);

-- -----------------------------------------------------------------------------
-- 7. Tábla: request_status_logs (Állapotváltozások audit naplója)
-- -----------------------------------------------------------------------------
CREATE TABLE `request_status_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `request_id` VARCHAR(15) NOT NULL,
  `previous_status` VARCHAR(30) NULL,
  `new_status` VARCHAR(30) NOT NULL,
  `changed_by_user_id` INT NULL,
  `notes` VARCHAR(255) NULL,
  `timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_logs_request` FOREIGN KEY (`request_id`) REFERENCES `rescue_requests` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_logs_user` FOREIGN KEY (`changed_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO `request_status_logs` (`request_id`, `previous_status`, `new_status`, `changed_by_user_id`, `notes`) VALUES
('REC-8241', NULL, 'Pending', 1, 'Webes mentéskérés beérkezett'),
('REC-8241', 'Pending', 'Assigned', 2, 'Kovács Péter sofőr kijelölve (RES-001)'),
('REC-8241', 'Assigned', 'OnWay', 2, 'Sofőr elindult a helyszínre');

-- -----------------------------------------------------------------------------
-- 8. Tábla: invoices (Számlázási és fizetési adatok)
-- -----------------------------------------------------------------------------
CREATE TABLE `invoices` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `request_id` VARCHAR(15) NOT NULL UNIQUE,
  `invoice_number` VARCHAR(30) NOT NULL UNIQUE,
  `net_amount` DECIMAL(10, 2) NOT NULL,
  `vat_amount` DECIMAL(10, 2) NOT NULL,
  `gross_amount` DECIMAL(10, 2) NOT NULL,
  `payment_method` ENUM('Készpénz', 'Bankkártya', 'Átutalás', 'Biztosítós közvetlen') NOT NULL,
  `is_paid` TINYINT(1) NOT NULL DEFAULT 0,
  `issued_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_invoices_request` FOREIGN KEY (`request_id`) REFERENCES `rescue_requests` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 9. Tábla: customer_reviews (Ügyféli értékelések)
-- -----------------------------------------------------------------------------
CREATE TABLE `customer_reviews` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `request_id` VARCHAR(15) NOT NULL UNIQUE,
  `rating` TINYINT NOT NULL CHECK (`rating` BETWEEN 1 AND 5),
  `comment` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_reviews_request` FOREIGN KEY (`request_id`) REFERENCES `rescue_requests` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT INTO `customer_reviews` (`request_id`, `rating`, `comment`) VALUES
('REC-8241', 5, 'Nagyon gyorsan kiértek az M7-esre, segítőkész és profi sofőr!');

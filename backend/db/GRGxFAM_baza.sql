-- MySQL dump 10.13  Distrib 8.0.40, for Win64 (x86_64)
--
-- Host: localhost    Database: grgxfam
-- ------------------------------------------------------
-- Server version	8.0.40

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `drzave`
--
CREATE DATABASE IF NOT EXISTS GRGxFAM CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE GRGxFAM;

DROP TABLE IF EXISTS `drzave`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `drzave` (
  `id` tinyint unsigned NOT NULL AUTO_INCREMENT,
  `kod` char(2) COLLATE utf8mb4_unicode_ci NOT NULL,
  `naziv` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_drzave_kod` (`kod`),
  UNIQUE KEY `uq_drzave_naziv` (`naziv`)
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `kategorije`
--

DROP TABLE IF EXISTS `kategorije`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `kategorije` (
  `id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `naziv` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `opis` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kategorije_naziv` (`naziv`),
  UNIQUE KEY `uq_kategorije_slug` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `korisnici`
--

-- Role table must exist before `korisnici` adds its foreign key.
DROP TABLE IF EXISTS `uloge`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `uloge` (
  `id` tinyint unsigned NOT NULL AUTO_INCREMENT,
  `naziv` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `opis` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_uloge_naziv` (`naziv`)
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
-- Osnovne uloge dio su inicijalne sheme jer su potrebne za rad aplikacije.
INSERT INTO `uloge` (`id`, `naziv`, `opis`) VALUES
  (1, 'korisnik', 'Registrirani korisnik'),
  (2, 'urednik', 'Uređivanje vijesti i meetova'),
  (3, 'administrator', 'Administracija aplikacije');
DROP TABLE IF EXISTS `korisnici`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `korisnici` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `uloga_id` tinyint unsigned NOT NULL DEFAULT '1',
  `korisnicko_ime` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `lozinka_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ime` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `prezime` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `aktivan` tinyint(1) NOT NULL DEFAULT '1',
  `zadnja_prijava` datetime DEFAULT NULL,
  `kreirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `azurirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `drzava_id` tinyint unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_korisnici_email` (`email`),
  UNIQUE KEY `uq_korisnici_korisnicko_ime` (`korisnicko_ime`),
  KEY `fk_korisnici_uloga` (`uloga_id`),
  KEY `fk_korisnici_drzave` (`drzava_id`),
  CONSTRAINT `fk_korisnici_drzave` FOREIGN KEY (`drzava_id`) REFERENCES `drzave` (`id`),
  CONSTRAINT `fk_korisnici_uloga` FOREIGN KEY (`uloga_id`) REFERENCES `uloge` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `meetovi`
--

DROP TABLE IF EXISTS `meetovi`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `meetovi` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `drzava_id` tinyint unsigned NOT NULL,
  `kreirao_korisnik_id` int unsigned DEFAULT NULL,
  `naziv` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(170) COLLATE utf8mb4_unicode_ci NOT NULL,
  `opis` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `mjesto` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `adresa` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` decimal(9,6) NOT NULL,
  `longitude` decimal(9,6) NOT NULL,
  `pocetak` datetime NOT NULL,
  `kraj` datetime DEFAULT NULL,
  `max_vozila` smallint unsigned DEFAULT NULL,
  `status` enum('nacrt','objavljen','arhiviran','otkazan','zavrsen') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'nacrt',
  `kreirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `azurirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_meetovi_slug` (`slug`),
  KEY `idx_meetovi_status_pocetak` (`status`,`pocetak`),
  KEY `idx_meetovi_drzava` (`drzava_id`),
  KEY `fk_meetovi_kreirao` (`kreirao_korisnik_id`),
  CONSTRAINT `fk_meetovi_drzava` FOREIGN KEY (`drzava_id`) REFERENCES `drzave` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_meetovi_kreirao` FOREIGN KEY (`kreirao_korisnik_id`) REFERENCES `korisnici` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_meetovi_lat` CHECK ((`latitude` between -(90) and 90)),
  CONSTRAINT `chk_meetovi_lng` CHECK ((`longitude` between -(180) and 180)),
  CONSTRAINT `chk_meetovi_vrijeme` CHECK (((`kraj` is null) or (`kraj` > `pocetak`)))
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sesije`
--

DROP TABLE IF EXISTS `sesije`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sesije` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned DEFAULT NULL,
  `session_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `session_data` json NOT NULL,
  `kreirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `zadnja_aktivnost` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `istjece` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sesije_hash` (`session_hash`),
  KEY `idx_sesije_istek` (`istjece`),
  KEY `idx_sesije_user_id` (`user_id`),
  CONSTRAINT `fk_sesije_korisnik` FOREIGN KEY (`user_id`) REFERENCES `korisnici` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `slike`
--

DROP TABLE IF EXISTS `slike`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `slike` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `putanja` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `originalni_naziv` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mime_tip` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `velicina_bytes` int unsigned NOT NULL,
  `alt_tekst` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ucitao_id` int unsigned DEFAULT NULL,
  `kreirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_slike_putanja` (`putanja`),
  KEY `fk_slike_ucitao` (`ucitao_id`),
  CONSTRAINT `fk_slike_ucitao` FOREIGN KEY (`ucitao_id`) REFERENCES `korisnici` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vijesti`
--

DROP TABLE IF EXISTS `vijesti`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `vijesti` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `kategorija_id` smallint unsigned NOT NULL,
  `autor_id` int unsigned NOT NULL,
  `slika_id` int unsigned DEFAULT NULL,
  `naslov` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(220) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sazetak` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sadrzaj` mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('nacrt','objavljeno','povuceno') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'nacrt',
  `objavljeno_u` datetime DEFAULT NULL,
  `kreirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `azurirano` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_vijesti_slug` (`slug`),
  KEY `idx_vijesti_status_datum` (`status`,`objavljeno_u`),
  KEY `idx_vijesti_kategorija` (`kategorija_id`),
  KEY `idx_vijesti_autor` (`autor_id`),
  KEY `fk_vijesti_slika` (`slika_id`),
  FULLTEXT KEY `ft_vijesti_pretraga` (`naslov`,`sazetak`,`sadrzaj`),
  CONSTRAINT `fk_vijesti_autor` FOREIGN KEY (`autor_id`) REFERENCES `korisnici` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_vijesti_kategorija` FOREIGN KEY (`kategorija_id`) REFERENCES `kategorije` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_vijesti_slika` FOREIGN KEY (`slika_id`) REFERENCES `slike` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-13 21:09:36






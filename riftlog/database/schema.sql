-- RiftLog database
-- Creates the tables and fills them with starting data
-- Run the whole script in MySQL Workbench
-- WARNING: deletes and recreates the riflog database every time

DROP DATABASE IF EXISTS riftlog;
CREATE DATABASE riftlog;
USE riftlog;

-- Players (passwords will be added for milestone 3)
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Champions
-- id = Data Dragon ID used in image URLS
CREATE TABLE champions (
    id VARCHAR(30) PRIMARY KEY,
    name VARCHAR(30) NOT NULL,
    title VARCHAR(60) NOT NULL,
    roles VARCHAR(60) NOT NULL
);

-- Matches
-- matches a player has logged, one player has many matches;
-- each match is played with one champ
CREATE TABLE matches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  champion_id VARCHAR(30) NOT NULL,
  result ENUM('win','loss') NOT NULL,
  kills TINYINT UNSIGNED NOT NULL DEFAULT 0,
  deaths TINYINT UNSIGNED NOT NULL DEFAULT 0,
  assists TINYINT UNSIGNED NOT NULL DEFAULT 0,
  cs SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  duration_min TINYINT UNSIGNED NOT NULL,
  played_on DATE NOT NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (champion_id) REFERENCES champions(id)
);

-- Starting data (made up data for testing)

INSERT INTO users (username, email) VALUES
    ('testplayer', 'testplayer@email.com');

INSERT INTO champions (id, name, title, roles) VALUES
    ('Ahri',        'Ahri',         'the Nine-Tailed Fox',    'Mage,Assassin'),
    ('Fizz',        'Fizz',         'the Tidal Trickster',    'Assassin,Fighter'),
    ('Jhin',        'Jhin',         'the Virtuoso',           'Marksman,Mage'),
    ('Katarina',    'Katarina',     'the Sinister Blade',     'Assassin,Mage'),
    ('Chogath',     'Cho''Gath',    'the Terror of the Void', 'Tank,Mage'),
    ('MissFortune', 'Miss Fortune', 'the Bounty Hunter',      'Marksman,Mage'),
    ('Viego',       'Viego',        'the Ruined King',        'Fighter,Assassin'),
    ('Mordekaiser', 'Mordekaiser',  'the Iron Revenant',      'Fighter,Mage'),
    ('Lux',         'Lux',          'the Lady of Luminosity', 'Mage,Support'),
    ('Syndra',      'Syndra',       'the Dark Sovereign',     'Mage'),
    ('Pyke',        'Pyke',         'the Bloodharbor Ripper', 'Support,Assassin'),
    ('Teemo',       'Teemo',        'the Swift Scout',        'Marksman,Mage');

INSERT INTO matches (user_id, champion_id, result, kills, deaths, assists, cs, duration_min, played_on, notes) VALUES
    (1, 'Ahri',  'win',  8, 3, 10, 182, 28, '2026-11-08', 'Good roams bot'),
    (1, 'Ahri',  'loss', 2, 6,  4, 150, 31, '2026-11-09', NULL),
    (1, 'Jhin',  'win', 11, 2,  7, 214, 30, '2026-11-10', 'Fourth shot carried'),
    (1, 'Lux',   'loss', 1, 5, 14,  35, 26, '2026-11-11', 'Missed too many binds');

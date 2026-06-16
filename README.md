# VoteMe

VoteMe ist eine lokale Web-App für Outfit-Bewertungen bei einer Party.

## Funktionen
- Registrieren mit Name, Passwort und eigenem Foto
- Login erneut möglich, um die Stimme später zu ändern
- Alle Gäste-Fotos werden angezeigt, der eigene Eintrag ist nicht sichtbar
- Abstimmung per Klick + Bestätigung
- Admin-Bereich mit Statistik, Benutzerliste und Passwortanzeige
- Admin kann manuell Stimmen hinzufügen oder abziehen
- Optimiert für Mobil und Desktop

## Standard-Admin-Zugang
- Benutzername: `admin`
- Passwort: `admin123`

## Installation
1. `npm install`
2. `npm start`
3. Öffne `http://localhost:3000`

## GitHub
- Dieses Projekt kannst du mit Git lokal versionieren und auf GitHub hochladen.
- GitHub speichert nur den Quellcode, es führt aber keinen Node.js-Backend-Server aus.
- Wenn du das Backend live nutzen willst, musst du die App auf einem Laptop oder einem geeigneten Server starten.

## GitHub-Veröffentlichung
1. `git init`
2. `git add .`
3. `git commit -m "Initiale VoteMe Web-App"`
4. Erstelle ein neues GitHub-Repository auf github.com.
5. `git remote add origin https://github.com/DEIN-BENUTZERNAME/REPO-NAME.git`
6. `git branch -M main`
7. `git push -u origin main`

Wenn du das Projekt später aktualisierst, reicht:
- `git add .`
- `git commit -m "Änderung beschreiben"`
- `git push`

## Speicherung
- Nutzerdaten werden lokal in `data/data.json` gespeichert.
- Hochgeladene Fotos werden in `public/uploads` abgelegt.
- Das bedeutet: Backend und Dateispeicherung laufen lokal auf dem Rechner, auf dem du `npm start` ausführst.

## Hinweis
Die App speichert Daten lokal in `data/data.json` und Bilder in `public/uploads`.

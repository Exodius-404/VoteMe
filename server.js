/*
    VoteMe - server.js
    ------------------
    Einfacher Express-Server für die lokale VoteMe-App.

    - Konfiguration (Port, Admin-Credentials)
    - Einfache JSON-Datei als Datenbank (`data/data.json`)
    - Datei-Upload für Benutzerfotos mit `multer`
    - Session-basiertes Login (Gäste + Admin)
    - API-Endpunkte für Frontend: /api/users, /api/vote, /api/admin/*

    Hinweise:
    - Diese Datei ist absichtlich leichtgewichtig gehalten und verwendet
        synchrones Dateisystemzugriff (`fs.readFileSync`), um das Setup
        lokal einfach zu halten.
*/

const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const archiver = require('archiver');

// Express-Instanz und Umgebungs-Konstanten
const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_USERNAME = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASS || 'admin123';
// Pfad zur einfachen JSON-Datei, die die Daten speichert
const dbDirectory = path.join(__dirname, 'data');
const dbFile = path.join(dbDirectory, 'data.json');

if (!fs.existsSync(dbDirectory)) {
    fs.mkdirSync(dbDirectory, { recursive: true });
}
if (!fs.existsSync(dbFile)) {
    fs.writeFileSync(dbFile, JSON.stringify({ users: [] }, null, 2));
}

function loadDb() {
    const raw = fs.readFileSync(dbFile, 'utf8');
    return JSON.parse(raw);
}

function saveDb(data) {
    fs.writeFileSync(dbFile, JSON.stringify(data, null, 2));
}

function generateId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
// ---------------------------
// Hilfsfunktionen (DB, ID)
// ---------------------------
// `loadDb` / `saveDb` lesen bzw. schreiben die Datei `data/data.json`.
// Diese Implementierung ist synchron, weil der Anwendungsfall lokal
// und einfach sein soll; für produktive Systeme sollte man asynchrone
// Operationen und ein echtes DB-System verwenden.


app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: 'voteme-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, 'public', 'uploads')),
    filename: (req, file, cb) => {
        const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '-');
        cb(null, `${Date.now()}-${safeName}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
            return cb(new Error('Nur Bilddateien sind erlaubt.'));
        }
        cb(null, true);
    }
});

function requireUser(req, res, next) {
    if (!req.session.userId) {
        // Falls kein User in der Session ist: zum Login weiterleiten
        return res.redirect('/login');
    }
    next();
}

function requireAdmin(req, res, next) {
    if (!req.session.admin) {
        // Admin-spezifische Zugriffsprüfung: falls nicht eingeloggt, weiter zum Admin-Login
        return res.redirect('/admin/login');
    }
    next();
}

function buildVoteSummary(users) {
    const counts = {};
    users.forEach(user => {
        if (user.votedFor) {
            const key = user.votedFor.toString();
            counts[key] = (counts[key] || 0) + 1;
        }
    });
    return counts;
}

// ---------------------------
// Hilfs-Finder
// ---------------------------
// `findUserById` und `findUserByName` sind einfache Helfer, um Benutzer
// in unserem JSON-Array zu finden. Sie benutzen string-basierte Vergleiche.

function findUserById(users, id) {
    return users.find(user => user._id === id);
}

function findUserByName(users, name) {
    return users.find(user => user.username.toLowerCase() === name.toLowerCase().trim());
}

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

app.get('/register', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'register.html'));
});

app.get('/login', (req, res) => {
    if (req.session.admin) {
        return res.redirect('/admin');
    }
    res.sendFile(path.join(__dirname, 'views', 'login.html'));
});

app.get('/dashboard', requireUser, (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'dashboard.html'));
});

app.get('/admin/login', (req, res) => {
    return res.redirect('/login');
});

app.get('/admin', requireAdmin, (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

app.get('/login.html', (req, res) => res.redirect('/login'));
app.get('/register.html', (req, res) => res.redirect('/register'));
app.get('/admin-login.html', (req, res) => res.redirect('/login'));
app.get('/admin.html', (req, res) => res.redirect('/admin'));
app.get('/dashboard.html', (req, res) => res.redirect('/dashboard'));

app.post('/register', upload.single('photo'), (req, res) => {
    const { username, password } = req.body;
    if (!username || !password || !req.file) {
        return res.status(400).send('Bitte Namen, Passwort und ein Foto angeben.');
    }

    const db = loadDb();
    const existing = findUserByName(db.users, username);
    if (existing) {
        return res.status(400).send('Dieser Name wird bereits verwendet. Bitte wähle einen anderen Namen.');
    }

    const photoUrl = `/uploads/${req.file.filename}`;
    const newUser = {
        _id: generateId(),
        username: username.trim(),
        password: password.trim(),
        photo: photoUrl,
        votedFor: null,
        manualVotes: 0
    };
    db.users.push(newUser);
    saveDb(db);
    return res.redirect('/login');
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).send('Bitte Name und Passwort angeben.');
    }

    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        req.session.admin = true;
        return res.redirect('/admin');
    }

    const db = loadDb();
    const user = findUserByName(db.users, username);
    if (!user || user.password !== password.trim()) {
        return res.status(401).send('Ungültige Login-Daten.');
    }

    req.session.userId = user._id;
    return res.redirect('/dashboard');
});

app.post('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
});

app.post('/admin/login', (req, res) => {
    const { username, password } = req.body;
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        req.session.admin = true;
        return res.redirect('/admin');
    }
    return res.status(401).send('Ungültige Admin-Zugangsdaten.');
});

app.post('/admin/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/admin/login'));
});

app.get('/api/me', requireUser, (req, res) => {
    const db = loadDb();
    const user = findUserById(db.users, req.session.userId);
    if (!user) {
        return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
    }

    const votedForUser = user.votedFor ? findUserById(db.users, user.votedFor) : null;
    res.json({ username: user.username, votedForName: votedForUser ? votedForUser.username : null });
});

app.get('/api/users', requireUser, (req, res) => {
    const db = loadDb();
    const users = db.users;
    const voteCounts = buildVoteSummary(users);
    const currentUser = findUserById(users, req.session.userId);

    const mapped = users
        .filter(user => user._id !== req.session.userId)
        .map(user => ({
            _id: user._id,
            username: user.username,
            photo: user.photo,
            votes: (voteCounts[user._id] || 0) + (user.manualVotes || 0),
            selected: currentUser && currentUser.votedFor === user._id
        }))
        .sort((a, b) => b.votes - a.votes || a.username.localeCompare(b.username));

    res.json(mapped);
});

app.post('/api/vote', requireUser, (req, res) => {
    try {
        const { votedFor } = req.body;
        const db = loadDb();
        const currentUser = findUserById(db.users, req.session.userId);
        if (!currentUser) {
            return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        }

        if (!votedFor || votedFor === currentUser._id) {
            return res.status(400).json({ error: 'Du kannst dich nicht selbst wählen.' });
        }

        const target = findUserById(db.users, votedFor);
        if (!target) {
            return res.status(404).json({ error: 'Ausgewählter Gast existiert nicht.' });
        }

        currentUser.votedFor = target._id;
        saveDb(db);
        return res.json({ message: `Deine Stimme wurde für ${target.username} gespeichert.` });
    } catch (error) {
        console.error('Vote-Fehler:', error);
        return res.status(500).json({ error: 'Fehler beim Abstimmen. Bitte versuche es noch einmal.' });
    }
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
    const db = loadDb();
    const users = db.users;
    const voteCounts = buildVoteSummary(users);
    const mapped = users.map(user => {
        const votedForUser = user.votedFor ? findUserById(users, user.votedFor) : null;
        return {
            _id: user._id,
            username: user.username,
            password: user.password,
            photo: user.photo,
            voteCount: (voteCounts[user._id] || 0) + (user.manualVotes || 0),
            manualVotes: user.manualVotes || 0,
            votedForName: votedForUser ? votedForUser.username : 'keine'
        };
    });
    res.json(mapped);
});

app.get('/api/admin/stats', requireAdmin, (req, res) => {
    const db = loadDb();
    const users = db.users;
    const voteCounts = buildVoteSummary(users);
    const totalUsers = users.length;
    const sorted = users
        .map(user => ({
            username: user.username,
            votes: (voteCounts[user._id] || 0) + (user.manualVotes || 0)
        }))
        .sort((a, b) => b.votes - a.votes || a.username.localeCompare(b.username));
    const usersVoted = users.filter(user => user.votedFor).length;
    const totalVotes = sorted.reduce((sum, user) => sum + user.votes, 0);
    const topUsers = [
        { position: 1, username: sorted[0]?.username || null, votes: sorted[0]?.votes || 0 },
        { position: 2, username: sorted[1]?.username || null, votes: sorted[1]?.votes || 0 },
        { position: 3, username: sorted[2]?.username || null, votes: sorted[2]?.votes || 0 }
    ];

    res.json({
        totalUsers,
        usersVoted,
        totalVotes,
        topUsers
    });
});

app.post('/api/admin/check-password', requireAdmin, (req, res) => {
    const { password } = req.body;
    if (password === ADMIN_PASSWORD) {
        return res.json({ ok: true });
    }
    return res.status(401).json({ error: 'Falsches Admin-Passwort.' });
});

app.post('/api/admin/adjust-votes', requireAdmin, (req, res) => {
    try {
        const { userId, adjustment } = req.body;
        const db = loadDb();
        if (!userId || typeof adjustment !== 'number') {
            return res.status(400).json({ error: 'Ungültige Anfrage.' });
        }

        const user = findUserById(db.users, userId);
        if (!user) {
            return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        }

        user.manualVotes = (user.manualVotes || 0) + adjustment;
        if (user.manualVotes < 0) {
            user.manualVotes = 0;
        }
        saveDb(db);
        return res.json({ message: `Votes für ${user.username} wurden angepasst.` });
    } catch (error) {
        console.error('Admin-Adjust-Fehler:', error);
        return res.status(500).json({ error: 'Fehler beim Anpassen der Votes.' });
    }
});

app.post('/api/admin/reset-game', requireAdmin, (req, res) => {
    try {
        const db = loadDb();
        db.users = [];
        saveDb(db);

        const uploadsDir = path.join(__dirname, 'public', 'uploads');
        if (fs.existsSync(uploadsDir)) {
            fs.readdirSync(uploadsDir).forEach(file => {
                const filePath = path.join(uploadsDir, file);
                if (fs.lstatSync(filePath).isFile()) {
                    fs.unlinkSync(filePath);
                }
            });
        }

        return res.json({ message: 'Das Spiel wurde zurückgesetzt. Alle Benutzer und Bilder wurden entfernt.' });
    } catch (error) {
        console.error('Reset-Fehler:', error);
        return res.status(500).json({ error: 'Fehler beim Zurücksetzen des Spiels.' });
    }
});

app.get('/admin/download-images', requireAdmin, (req, res) => {
    const uploadsDir = path.join(__dirname, 'public', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
        return res.status(404).send('Keine Bilder zum Herunterladen vorhanden.');
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename=vote-me-images.zip');

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', err => {
        console.error('Archiv-Fehler:', err);
        res.status(500).send('Fehler beim Erstellen des Zip-Archivs.');
    });

    archive.pipe(res);
    archive.directory(uploadsDir, false);
    archive.finalize();
});

app.get('/api/admin/download-images', requireAdmin, (req, res) => {
    const uploadsDir = path.join(__dirname, 'public', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
        return res.status(404).send('Keine Bilder zum Herunterladen vorhanden.');
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename=vote-me-images.zip');

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', err => {
        console.error('Archiv-Fehler:', err);
        res.status(500).send('Fehler beim Erstellen des Zip-Archivs.');
    });

    archive.pipe(res);
    archive.directory(uploadsDir, false);
    archive.finalize();
});

app.listen(PORT, () => {
    console.log(`Server läuft auf Port ${PORT}`);
});
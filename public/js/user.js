/*
    public/js/user.js
    -----------------
    Client-seitiges JavaScript für eingeloggte Gäste.

    Aufgaben:
    - Basis-Infos des eingeloggten Users abrufen (/api/me)
    - Verfügbare Gäste laden (/api/users)
    - Abstimmen (POST /api/vote)
    - Logout

    Die Kommentare erklären DOM-Elemente, Ablauf und Fehlerbehandlung.
*/

document.addEventListener('DOMContentLoaded', () => {
        // DOM-Elemente im Dashboard
        const voteGrid = document.getElementById('vote-grid');
        const messageBox = document.getElementById('message-box');
        const selectedLabel = document.getElementById('selected-label');
        const userNameEl = document.getElementById('user-name');

    // Kleine UI-Hilfsfunktion zum Anzeigen von Nachrichten im Dashboard
    async function showMessage(text, type = 'info') {
        if (!messageBox) return;
        messageBox.textContent = text;
        messageBox.className = 'alert';
        messageBox.style.background = type === 'error' ? '#fee2e2' : '#eef2ff';
        messageBox.style.color = type === 'error' ? '#991b1b' : '#1e293b';
    }

    // Lädt die Dashboard-Daten und baut die UI auf
    async function loadDashboard() {
        // 1) Eigene Benutzerdaten abfragen. Wenn nicht eingeloggt, zurück zum Login.
        const res = await fetch('/api/me');
        if (res.status !== 200) {
            window.location.href = '/login';
            return;
        }
        const me = await res.json();
        userNameEl.textContent = me.username;
        selectedLabel.textContent = me.votedForName || 'noch nicht gewählt';

        // 2) Liste der wählbaren Gäste laden
        const listRes = await fetch('/api/users');
        const data = await listRes.json();
        voteGrid.innerHTML = '';
        if (data.length === 0) {
            showMessage('Noch keine weiteren Gäste verfügbar.');
        } else {
            showMessage(`Es sind ${data.length} Gäste für deine Stimme verfügbar.`);
        }

        // 3) Für jeden Gast eine Karte erzeugen und Click-Handler zum Abstimmen
        data.forEach(user => {
            const card = document.createElement('article');
            card.className = 'user-card';
            card.innerHTML = `
                <img src="${user.photo}" alt="Foto von ${user.username}">
                <div class="meta">
                    <div>
                        <strong>${user.username}</strong>
                        <span class="status-pill">${user.votes} Stimmen</span>
                    </div>
                </div>
                <button data-id="${user._id}">${user.selected ? 'Deine aktuelle Wahl' : 'Für diesen Look stimmen'}</button>
            `;
            const btn = card.querySelector('button');
            btn.addEventListener('click', async () => {
                // Verhindere erneutes Abstimmen auf den gleichen Teilnehmer
                if (user.selected) {
                    return showMessage('Du hast diesen Teilnehmer bereits gewählt.', 'info');
                }
                const confirmed = window.confirm(`Stimme für ${user.username} bestätigen?`);
                if (!confirmed) return;
                // POST an /api/vote mit der ID des gewählten Users
                const voteRes = await fetch('/api/vote', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({ votedFor: user._id })
                });
                const result = await voteRes.json();
                if (voteRes.ok) {
                    showMessage(result.message);
                    // Nach erfolgreichem Vote das Dashboard neu laden
                    loadDashboard();
                } else {
                    showMessage(result.error || 'Fehler beim Voten.', 'error');
                }
            });
            voteGrid.appendChild(card);
        });
    }

    const logoutButton = document.getElementById('logout-button');
    if (logoutButton) {
        logoutButton.addEventListener('click', async () => {
            await fetch('/logout', { method: 'POST' });
            window.location.href = '/login';
        });
    }

    if (voteGrid) {
        loadDashboard();
    }
});

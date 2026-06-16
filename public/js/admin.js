/*
    public/js/admin.js
    ------------------
    JavaScript für das Admin-Dashboard.

    Wichtige Bereiche:
    - Daten laden (`loadAdminData`) via `/api/admin/stats` und `/api/admin/users`
    - Rendering der Übersicht und der Top-3-Karten
    - Vollbild-Modus mit Passwortschutz zum Verlassen
    - Admin-Action: Votes anpassen (`/api/admin/adjust-votes`)

    Alle Kommentare hier sind auf Deutsch, damit die Logik leicht verständlich ist.
*/

document.addEventListener('DOMContentLoaded', async () => {
    const statsPanel = document.getElementById('stats-panel');
    const userTable = document.getElementById('user-table');
    const messageBox = document.getElementById('admin-message');
    const fullscreenButton = document.getElementById('fullscreen-button');
    const fullscreenOverlay = document.getElementById('fullscreen-overlay');
    const fullscreenStats = document.getElementById('fullscreen-stats');
    const fullscreenTop3 = document.getElementById('fullscreen-top3');
    const exitFullscreenButton = document.getElementById('exit-fullscreen-button');
    const exitPasswordModal = document.getElementById('exit-password-modal');
    const exitPasswordForm = document.getElementById('exit-password-form');
    const cancelPasswordButton = document.getElementById('cancel-password-button');
    const passwordError = document.getElementById('password-error');
    const adminPasswordExitInput = document.getElementById('admin-password-exit');
    let lastAdminStats = null;

    // Kurze Hilfsfunktion: Nachricht im Admin-Bereich anzeigen
    // `type` kann 'info' oder 'error' sein und ändert die Hintergrundfarbe
    async function showMessage(text, type = 'info') {
        if (!messageBox) return;
        messageBox.textContent = text;
        messageBox.className = 'alert';
        messageBox.style.background = type === 'error' ? '#fee2e2' : '#eef2ff';
        messageBox.style.color = type === 'error' ? '#991b1b' : '#1e293b';
    }

    // Render-Funktion für den Vollbild-Modus
    // Zeigt Gesamtzahlen und die Top-3 nebeneinander an (Name + Stimmen)
    function renderFullscreen(stats) {
        const topUsers = Array.isArray(stats.topUsers) ? stats.topUsers : [];
        fullscreenStats.innerHTML = `
            <div class="admin-card">
                <h2>Teilnehmer gesamt</h2>
                <p>${stats.totalUsers ?? 0}</p>
            </div>
            <div class="admin-card">
                <h2>Votes abgegeben</h2>
                <p>${stats.totalVotes ?? 0}</p>
            </div>
        `;

        fullscreenTop3.innerHTML = [0, 1, 2].map(index => {
            const top = topUsers[index] || { position: index + 1, username: null, votes: 0 };
            return `
                <div class="admin-card">
                    <h2>Platz ${top.position}</h2>
                    <p><strong>${top.username || 'Noch kein Teilnehmer'}</strong></p>
                    <span class="status-pill">${top.votes} Stimmen</span>
                </div>
            `;
        }).join('');
    }

    const restoreFullscreenOnLoad = sessionStorage.getItem('adminFullscreenActive') === 'true';

    // Lädt alle nötigen Daten für das Admin-Dashboard
    // - /api/admin/stats liefert Gesamtzahlen und Top-3
    // - /api/admin/users liefert die Teilnehmerliste (inkl. Passwörter für Admin-Ansicht)
    async function loadAdminData() {
        try {
            const statsRes = await fetch('/api/admin/stats');
            const statsContentType = statsRes.headers.get('content-type') || '';
            if (!statsRes.ok || !statsContentType.includes('application/json')) {
                window.location.href = '/admin/login';
                return;
            }
            const stats = await statsRes.json();
            lastAdminStats = stats;
            const topUsers = Array.isArray(stats.topUsers) ? stats.topUsers : [];
            if (restoreFullscreenOnLoad) {
                renderFullscreen(stats);
                fullscreenOverlay.classList.remove('hidden');
                fullscreenOverlay.setAttribute('aria-hidden', 'false');
            }
            statsPanel.innerHTML = `
                <div class="admin-card">
                    <h2>Gäste gesamt</h2>
                    <p>${stats.totalUsers ?? 0}</p>
                </div>
                <div class="admin-card">
                    <h2>Votes abgegeben</h2>
                    <p>${stats.totalVotes ?? 0}</p>
                </div>
                <div class="grid-cards">
                    <div class="admin-card">
                        <h2>Top 1</h2>
                        <p>${topUsers[0]?.username || 'Noch keine Votes'}</p>
                        <span class="status-pill">${topUsers[0]?.votes || 0} Stimmen</span>
                    </div>
                    <div class="admin-card">
                        <h2>Top 2</h2>
                        <p>${topUsers[1]?.username || '-'}</p>
                        <span class="status-pill">${topUsers[1]?.votes || 0} Stimmen</span>
                    </div>
                    <div class="admin-card">
                        <h2>Top 3</h2>
                        <p>${topUsers[2]?.username || '-'}</p>
                        <span class="status-pill">${topUsers[2]?.votes || 0} Stimmen</span>
                    </div>
                </div>
            `;

            const usersRes = await fetch('/api/admin/users');
            const usersContentType = usersRes.headers.get('content-type') || '';
            if (!usersRes.ok || !usersContentType.includes('application/json')) {
                showMessage('Fehler beim Laden der Teilnehmer.', 'error');
                return;
            }
            const users = await usersRes.json();
            userTable.innerHTML = '';
            if (users.length === 0) {
                showMessage('Keine registrierten Teilnehmer gefunden.');
            } else {
                messageBox.textContent = '';
            }

            // Für jeden Benutzer eine Karte rendern und Action-Buttons bereitstellen
            users.forEach(user => {
                const row = document.createElement('article');
                row.className = 'admin-card';
                row.innerHTML = `
                    <img src="${user.photo}" alt="Foto von ${user.username}">
                    <strong>${user.username}</strong>
                    <p>Passwort: <strong>${user.password}</strong></p>
                    <p>Aktuelle Wahl: ${user.votedForName || 'keine'}</p>
                    <p>Stimmen: ${user.voteCount} (+${user.manualVotes} Admin)</p>
                    <div class="admin-row">
                        <button data-user="${user._id}" data-action="add">+1</button>
                        <button data-user="${user._id}" data-action="remove">-1</button>
                    </div>
                `;
                row.querySelectorAll('button').forEach(btn => {
                    btn.addEventListener('click', async () => {
                        const action = btn.dataset.action;
                        const value = action === 'add' ? 1 : -1;
                        const res = await fetch('/api/admin/adjust-votes', {
                            method: 'POST',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({ userId: user._id, adjustment: value })
                        });
                        const result = await res.json();
                        if (res.ok) {
                            showMessage(result.message);
                            loadAdminData();
                        } else {
                            showMessage(result.error || 'Fehler beim Anpassen der Votes.', 'error');
                        }
                    });
                });
                userTable.appendChild(row);
            });
        } catch (error) {
            showMessage('Fehler beim Laden der Admin-Daten.', 'error');
            console.error('Admin load error:', error);
        }
    }

    // Abmelden: Session beenden und Vollbild-Flag zurücksetzen
    const logoutButton = document.getElementById('admin-logout-button');
    const downloadImagesButton = document.getElementById('download-images-button');
    const resetGameButton = document.getElementById('reset-game-button');

    if (logoutButton) {
        logoutButton.addEventListener('click', async () => {
            sessionStorage.setItem('adminFullscreenActive', 'false');
            await fetch('/admin/logout', { method: 'POST' });
            window.location.href = '/admin/login';
        });
    }

    if (downloadImagesButton) {
        downloadImagesButton.addEventListener('click', () => {
            window.location.href = '/api/admin/download-images';
        });
    }

    if (resetGameButton) {
        resetGameButton.addEventListener('click', async () => {
            const confirmed = window.confirm('Möchtest du das Spiel wirklich zurücksetzen? Alle Daten und Bilder werden gelöscht.');
            if (!confirmed) return;
            const res = await fetch('/api/admin/reset-game', { method: 'POST' });
            const result = await res.json();
            if (res.ok) {
                showMessage(result.message, 'info');
                loadAdminData();
            } else {
                showMessage(result.error || 'Fehler beim Zurücksetzen.', 'error');
            }
        });
    }

    if (fullscreenButton) {
        fullscreenButton.addEventListener('click', () => {
            if (!lastAdminStats) return;
            renderFullscreen(lastAdminStats);
            fullscreenOverlay.classList.remove('hidden');
            fullscreenOverlay.setAttribute('aria-hidden', 'false');
            sessionStorage.setItem('adminFullscreenActive', 'true');
        });
    }

    // Hilfsfunktion: schließt das Passwort-Modal und bereinigt Eingaben
    function hideExitPasswordModal() {
        if (!exitPasswordModal) return;
        exitPasswordModal.classList.add('hidden');
        passwordError.textContent = '';
        if (adminPasswordExitInput) {
            adminPasswordExitInput.value = '';
        }
    }

    if (exitFullscreenButton) {
        exitFullscreenButton.addEventListener('click', () => {
            if (!exitPasswordModal) return;
            exitPasswordModal.classList.remove('hidden');
            if (adminPasswordExitInput) {
                adminPasswordExitInput.focus();
            }
        });
    }

    if (cancelPasswordButton) {
        cancelPasswordButton.addEventListener('click', hideExitPasswordModal);
    }

    if (exitPasswordForm) {
        exitPasswordForm.addEventListener('submit', async event => {
            event.preventDefault();
            const password = adminPasswordExitInput ? adminPasswordExitInput.value.trim() : '';
            const res = await fetch('/api/admin/check-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password })
            });
            if (res.ok) {
                hideExitPasswordModal();
                fullscreenOverlay.classList.add('hidden');
                fullscreenOverlay.setAttribute('aria-hidden', 'true');
                sessionStorage.setItem('adminFullscreenActive', 'false');
            } else {
                const result = await res.json();
                passwordError.textContent = result.error || 'Falsches Passwort.';
            }
        });
    }

    // Escape-Taste schließt das Passwort-Modal (falls offen)
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            hideExitPasswordModal();
        }
    });

    if (statsPanel && userTable) {
        loadAdminData();
    }
});

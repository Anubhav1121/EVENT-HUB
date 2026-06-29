let currentUser = null;

const BRANCHES = ['MCA', 'BCA', 'BPT', 'BSCNURSING', 'MPT', 'BSC', 'BCOM', 'BA', 'BTECH', 'OTHER'];
const COLLEGES = ['CCSIT', 'COLLEGE OF NURSING', 'COLLEGE OF DENTAL', 'COLLEGE OF ARTS', 'Engineering', 'OTHER'];

let lookupCache = { courses: [], colleges: [] };
let myRegistrationsCache = [];
let myRegisteredEventIds = new Set();

window.addEventListener('DOMContentLoaded', async () => {
    const userJson = localStorage.getItem('currentUser');
    if (!userJson) {
        window.location.href = 'index.html';
        return;
    }
    currentUser = JSON.parse(userJson);
    await refreshCurrentProfile();
    loadLookups().catch(console.error);
    preloadMyRegistrations().catch(console.error);
    initDashboard();
});

function toggleTheme() {
    // Theme toggle removed for minimalism
}

window.confirmLogout = function () {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.clear(); // Clear all to be safe
        window.location.href = 'index.html';
    }
}

window.closeDashboard = function () {
    window.location.href = 'index.html';
}

window.goBack = function () {
    const firstLink = document.querySelector('.nav-links li');
    if (firstLink) firstLink.click();
}

window.hideSidebar = function () {
    const sb = document.getElementById('sidebar');
    if (!sb) return;
    sb.classList.add('sidebar-hidden');
    sb.classList.remove('open');
}

window.showSidebar = function () {
    const sb = document.getElementById('sidebar');
    if (!sb) return;
    sb.classList.remove('sidebar-hidden');
    sb.classList.add('open');
}

window.toggleSidebarMenu = function () {
    const sb = document.getElementById('sidebar');
    if (!sb) return;
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    const isHidden = sb.classList.contains('sidebar-hidden');
    const isVisible = isMobile ? (sb.classList.contains('open') && !isHidden) : !isHidden;
    if (isVisible) {
        window.hideSidebar();
    } else {
        window.showSidebar();
    }
}

function showToast(message, type = 'success') {
    let wrap = document.getElementById('toast-wrap');
    if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'toast-wrap';
        document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerText = message;
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('visible'), 50);
    setTimeout(() => {
        el.classList.remove('visible');
        setTimeout(() => el.remove(), 300);
    }, 3200);
}

function setLoading(isLoading, text = 'Loading...') {
    let overlay = document.getElementById('loading-overlay');
    if (!overlay && isLoading) {
        overlay = document.createElement('div');
        overlay.id = 'loading-overlay';
        overlay.innerHTML = `<div class="loader-card">
            <div class="spinner"></div>
            <span id="loader-text">${text}</span>
        </div>`;
        document.body.appendChild(overlay);
    }
    if (overlay) {
        const label = document.getElementById('loader-text');
        if (label) label.innerText = text;
        overlay.style.display = isLoading ? 'flex' : 'none';
    }
}

async function loadLookups() {
    try {
        const res = await api.getLookups();
        lookupCache = {
            courses: res.courses?.length ? res.courses : BRANCHES,
            colleges: res.colleges?.length ? res.colleges : COLLEGES
        };
    } catch (err) {
        console.warn('Lookup fetch failed, using defaults', err.message);
        lookupCache = { courses: BRANCHES, colleges: COLLEGES };
    }
}


function getDefaultAvatarDataUri(name = 'User') {
    const initial = encodeURIComponent((name || 'U').charAt(0).toUpperCase());
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' x2='1' y1='0' y2='1'%3E%3Cstop stop-color='%232563eb'/%3E%3Cstop offset='1' stop-color='%237c3aed'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='160' height='160' rx='80' fill='url(%23g)'/%3E%3Ctext x='50%25' y='56%25' text-anchor='middle' font-size='70' fill='white' font-family='Arial, sans-serif' font-weight='700'%3E" + initial + "%3C/text%3E%3C/svg%3E";
}

function getProfileImageSrc(user = currentUser) {
    return user?.profile_image || user?.photo || getDefaultAvatarDataUri(user?.name);
}

function updateProfileImages() {
    const src = getProfileImageSrc();
    const topImage = document.getElementById('top-profile-image');
    if (topImage) topImage.src = src;

    const sidebarAvatar = document.getElementById('sidebar-avatar');
    if (sidebarAvatar) {
        sidebarAvatar.innerHTML = '<img src="' + src + '" alt="' + currentUser.name + ' avatar">';
    }
}

async function refreshCurrentProfile() {
    if (!currentUser || !localStorage.getItem('authToken')) return;
    try {
        const res = await api.getProfile(currentUser.username);
        if (res.user) {
            currentUser = { ...currentUser, ...res.user };
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
        }
    } catch (err) {
        console.warn('Profile refresh failed:', err.message);
    }
}

async function preloadMyRegistrations() {
    if (!currentUser) return;
    try {
        myRegistrationsCache = await api.getRegistrationsByUser(currentUser.username);
        myRegisteredEventIds = new Set(myRegistrationsCache.map(r => r.event_id));
    } catch (err) {
        console.warn('Registration preload failed', err.message);
    }
}

function initDashboard() {
    document.getElementById('sidebar-role').innerText = currentUser.role.toUpperCase();
    document.getElementById('sidebar-name').innerText = currentUser.name;
    document.getElementById('top-username').innerText = `Hello, ${currentUser.name}`;
    updateProfileImages();

    const linksUl = document.getElementById('nav-links');
    linksUl.innerHTML = '';

    let links = [];
    if (currentUser.role === 'admin') {
        links = [
            { label: 'Dashboard', icon: '📊' },
            { label: 'Add Event', icon: '➕' },
            { label: 'All Events', icon: '📅' },
            { label: 'Registered Students', icon: '👩‍🎓' },
            { label: 'Past Events', icon: '📜' },
            { label: 'All Users', icon: '👥' },
            { label: 'Profile', icon: '👤' }
        ];
    } else if (currentUser.role === 'organizer') {
        links = [
            { label: 'My Events', icon: '📅' },
            { label: 'Create Event', icon: '➕' },
            { label: 'My Registrations', icon: '👩‍🎓' },
            { label: 'Past Events', icon: '📜' },
            { label: 'Smart Suggestions', icon: '💡' },
            { label: 'Profile', icon: '👤' }
        ];
    } else if (currentUser.role === 'student') {
        links = [
            { label: 'Browse Events', icon: '📅' },
            { label: 'My Registrations', icon: '🎟️' },
            { label: 'Past Events', icon: '📜' },
            { label: 'Profile', icon: '👤' }
        ];
    }

    links.forEach((l, idx) => {
        const li = document.createElement('li');
        li.innerHTML = `<span style="margin-right:8px">${l.icon}</span> ${l.label}`;
        if (idx === 0) li.classList.add('active');
        li.onclick = () => {
            document.querySelectorAll('.nav-links li').forEach(el => el.classList.remove('active'));
            li.classList.add('active');
            renderView(l.label);
            if (window.innerWidth <= 768) {
                window.hideSidebar();
            }
        };
        linksUl.appendChild(li);
    });

    renderView(links[0].label);
}

async function renderView(view) {
    const content = document.getElementById('content-area');
    content.innerHTML = '<div class="text-center mt-3" style="font-size:1.2rem">⏳ Loading...</div>';

    try {
        // Manage persistent back button visibility
        const backBtn = document.getElementById('nav-back-btn');
        if (backBtn) {
            const isHome = (view === 'Dashboard' || view === 'My Events' || view === 'Browse Events');
            backBtn.style.display = isHome ? 'none' : 'flex';
        }

        switch (view) {
            case 'Dashboard': return await renderAdminDash(content);
            case 'Add Event': return await renderCreateEvent(content);
            case 'All Events': return await renderBrowseEvents(content, 'all');
            case 'Registered Students': return await renderRegisteredStudents(content);
            case 'Past Events': return await renderPastEvents(content);
            case 'All Users': return await renderAllUsers(content);
            case 'My Events': return await renderMyEvents(content);
            case 'Create Event': return await renderCreateEvent(content);
            case 'My Registrations': return await renderMyRegistrations(content);
            case 'Browse Events': return await renderBrowseEvents(content, 'upcoming');
            case 'Smart Suggestions': return renderSmartSuggestions(content);
            case 'Profile': return renderProfile(content);
        }
    } catch (err) {
        content.innerHTML = `<div class="dash-card"><p style="color:#ff4d4f">❌ Error: ${err.message}</p></div>`;
    }
}


/* ============================================================
   ADMIN VIEWS
   ============================================================ */

async function renderAdminDash(container) {
    const stats = await api.getStats();
    container.innerHTML = `
        <h2 class="mb-3">📊 Admin Dashboard</h2>
        <div class="dashboard-grid">
            <div class="dash-card stat-card" style="border-top:3px solid #3b82f6">
                <h3>👥 Total Users</h3>
                <div class="value">${stats.users}</div>
            </div>
            <div class="dash-card stat-card" style="border-top:3px solid #8b5cf6">
                <h3>📅 Total Events</h3>
                <div class="value">${stats.events}</div>
            </div>
            <div class="dash-card stat-card" style="border-top:3px solid #10b981">
                <h3>🎟️ Registrations</h3>
                <div class="value">${stats.registrations}</div>
            </div>
            <div class="dash-card stat-card" style="border-top:3px solid #f59e0b">
                <h3>📆 Upcoming Events</h3>
                <div class="value">${stats.upcoming || 0}</div>
            </div>
            <div class="dash-card stat-card" style="border-top:3px solid #ec4899">
                <h3>👩‍🎓 Students</h3>
                <div class="value">${stats.students || 0}</div>
            </div>
            <div class="dash-card stat-card" style="border-top:3px solid #f97316">
                <h3>🎤 Organizers</h3>
                <div class="value">${stats.organizers || 0}</div>
            </div>
        </div>
        <div class="dash-card" style="margin-top: 1.5rem; position: relative; height: 320px; width: 100%;">
            <h3 class="mb-2">System Overview</h3>
            <canvas id="overviewChart"></canvas>
        </div>
    `;

    const ctx = document.getElementById('overviewChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Users', 'Events', 'Registrations', 'Upcoming', 'Students', 'Organizers'],
            datasets: [{
                label: 'System Stats',
                data: [stats.users, stats.events, stats.registrations, stats.upcoming || 0, stats.students || 0, stats.organizers || 0],
                backgroundColor: ['#4A90E2', '#764ba2', '#00c853', '#ff6d00', '#e91e63', '#ffc107'],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
    });
}


/* ============================================================
   REGISTERED STUDENTS (Admin + Organizer)
   ============================================================ */

async function renderRegisteredStudents(container) {
    const regs = await api.getRegistrations();

    if (regs.length === 0) {
        container.innerHTML = '<div class="dash-card text-center"><p class="muted">No students have registered yet.</p></div>';
        return;
    }

    // Group registrations by event
    const grouped = {};
    regs.forEach(r => {
        if (!grouped[r.event_title]) grouped[r.event_title] = [];
        grouped[r.event_title].push(r);
    });

    let html = `
        <div class="view-header">
            <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
            <h2 class="mb-3">👩‍🎓 Registered Students</h2>
        </div>`;

    for (const eventTitle in grouped) {
        const students = grouped[eventTitle];
        html += `
            <div class="dash-card mb-2" style="margin-bottom:1.5rem">
                <h3 style="margin-bottom:1rem; color:var(--primary-color)">📅 ${eventTitle} <span class="muted" style="font-size:0.85rem">(${students.length} registered)</span></h3>
                <div style="overflow-x:auto">
                    <table style="width:100%; border-collapse:collapse; font-size:0.95rem">
                        <thead>
                            <tr style="border-bottom:2px solid rgba(0,0,0,0.1); text-align:left">
                                <th style="padding:10px">#</th>
                                <th style="padding:10px">Student Name</th>
                                <th style="padding:10px">Username</th>
                                <th style="padding:10px">Email</th>
                                <th style="padding:10px">Phone</th>
                                <th style="padding:10px">Branch</th>
                                <th style="padding:10px">College</th>
                                <th style="padding:10px">Registered On</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${students.map((s, i) => {
            const avatarSrc = s.user_profile_image || s.user_photo || getDefaultAvatarDataUri(s.user_name);
            return `
                                    <tr style="border-bottom:1px solid rgba(0,0,0,0.05)">
                                        <td style="padding:10px">${i + 1}</td>
                                        <td style="padding:10px; display:flex; align-items:center; gap:8px">
                                            <img src="${avatarSrc}" style="width:32px; height:32px; border-radius:50%; object-fit:cover; border:1px solid #ddd">
                                            <strong>${s.user_name}</strong>
                                        </td>
                                        <td style="padding:10px">${s.username}</td>
                                        <td style="padding:10px">${s.user_email || '-'}</td>
                                        <td style="padding:10px">${s.user_phone || '-'}</td>
                                        <td style="padding:10px">${s.user_branch || '-'}</td>
                                        <td style="padding:10px">${s.user_college || '-'}</td>
                                        <td style="padding:10px">${new Date(s.created_at).toLocaleString()}</td>
                                    </tr>
                                `;
        }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    container.innerHTML = html;
}


/* ============================================================
   PAST EVENTS (All roles)
   ============================================================ */

async function renderPastEvents(container) {
    const events = await api.getEvents();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const pastEvents = events.filter(ev => new Date(ev.date) < today);

    if (pastEvents.length === 0) {
        container.innerHTML = '<div class="dash-card text-center"><p class="muted">No past events found.</p></div>';
        return;
    }

    let html = `
        <div class="view-header">
            <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
            <h2 class="mb-3">📜 Past Events</h2>
        </div>
        <div class="events-view">`;

    for (const ev of pastEvents) {
        const d = new Date(ev.date).toDateString();
        const branches = ev.target_branches || [];
        const colleges = ev.target_colleges || [];
        const badgesHtml = [
            ...branches.map(b => `<span style="background:#764ba2;color:#fff;padding:3px 10px;border-radius:20px;font-size:0.75rem;margin:2px">${b}</span>`),
            ...colleges.map(c => `<span style="background:#4A90E2;color:#fff;padding:3px 10px;border-radius:20px;font-size:0.75rem;margin:2px">${c}</span>`)
        ].join('');
        const imageHtml = ev.image ? `<div class="event-thumb"><img src="${ev.image}" alt="${ev.title}"></div>` : '';

        html += `
            <div class="dash-card" style="margin-bottom:1rem; opacity:0.85; border-left:4px solid #a3aed1">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px">
                    ${imageHtml}
                    <div style="flex:1">
                        <h3>${ev.title} <span style="font-size:0.75rem; background:#ff4d4f; color:#fff; padding:2px 10px; border-radius:12px">PAST</span></h3>
                        <p class="muted">${d} • ${ev.time} • ${ev.venue}</p>
                        <p style="margin-top:5px">${ev.description || ''}</p>
                        <div style="margin-top:6px">${badgesHtml}</div>
                        <p class="muted" style="margin-top:6px"><small>Organizer: ${ev.organizer} | Capacity: ${ev.capacity}</small></p>
                    </div>
                </div>
            </div>
        `;
    }

    html += '</div>';
    container.innerHTML = html;
    applyEventFilters();
}


/* ============================================================
   ALL USERS (Admin)
   ============================================================ */

async function renderAllUsers(container) {
    try {
        const res = await fetch(`${API_URL}/users`);
        const users = await res.json();

        let html = `
            <div class="view-header" style="justify-content:space-between; flex-wrap:wrap; gap:12px">
                <div style="display:flex; align-items:center">
                    <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
                    <h2 class="mb-3">👥 All Users</h2>
                </div>
                <input type="text" id="user-search" class="glass-input" placeholder="🔍 Search user..."
                       oninput="filterUsers()" style="max-width:320px; background:white;color:#333;border:1px solid #ddd">
            </div>`;
        html += '<div style="overflow-x:auto"><table id="users-table" style="width:100%; border-collapse:collapse; font-size:0.95rem">';
        html += `
            <thead>
                <tr style="border-bottom:2px solid rgba(0,0,0,0.1); text-align:left">
                    <th style="padding:10px">#</th>
                    <th style="padding:10px">Name</th>
                    <th style="padding:10px">Username</th>
                    <th style="padding:10px">Role</th>
                    <th style="padding:10px">Email</th>
                    <th style="padding:10px">Phone</th>
                    <th style="padding:10px">Course</th>
                    <th style="padding:10px">College</th>
                </tr>
            </thead>
            <tbody>
        `;

        users.forEach((u, i) => {
            const roleBadge = u.role === 'admin' ? '🛡️ Admin' :
                u.role === 'organizer' ? '🎤 Organizer' : '👩‍🎓 Student';
            html += `
                <tr class="user-row" data-search="${(u.name + u.username + (u.email || '') + (u.branch || '') + (u.college || '')).toLowerCase()}" style="border-bottom:1px solid rgba(0,0,0,0.05)">
                    <td style="padding:10px">${i + 1}</td>
                    <td style="padding:10px"><strong>${u.name}</strong></td>
                    <td style="padding:10px">${u.username}</td>
                    <td style="padding:10px">${roleBadge}</td>
                    <td style="padding:10px">${u.email || '-'}</td>
                    <td style="padding:10px">${u.phone || '-'}</td>
                    <td style="padding:10px">${u.branch || '-'}</td>
                    <td style="padding:10px">${u.college || '-'}</td>
                </tr>
            `;
        });

        html += '</tbody></table></div>';
        container.innerHTML = html;
    } catch (err) {
        container.innerHTML = `<div class="dash-card"><p style="color:red">Error loading users: ${err.message}</p></div>`;
    }
}

window.filterUsers = function () {
    const q = (document.getElementById('user-search')?.value || '').toLowerCase();
    document.querySelectorAll('.user-row').forEach(row => {
        const token = row.getAttribute('data-search');
        row.style.display = token.includes(q) ? 'table-row' : 'none';
    });
};


/* ============================================================
   BROWSE EVENTS (All / Upcoming)
   ============================================================ */

async function renderBrowseEvents(container, filter) {
    if (!lookupCache.courses.length || !lookupCache.colleges.length) await loadLookups();
    if (currentUser.role === 'student') {
        await preloadMyRegistrations();
    }

    const events = await api.getEvents();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let filtered = events;
    if (filter === 'upcoming') {
        filtered = events.filter(ev => new Date(ev.date) >= today);
    }

    if (filtered.length === 0) {
        container.innerHTML = '<div class="dash-card text-center"><p class="muted">No events available right now.</p></div>';
        return;
    }

    const courseOptions = lookupCache.courses.map(c => `<option value="${c}">${c}</option>`).join('');
    const collegeOptions = lookupCache.colleges.map(c => `<option value="${c}">${c}</option>`).join('');

    let html = `
        <div class="view-header">
            <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
            <h2 class="mb-3">${filter === 'upcoming' ? '📅 Upcoming Events' : '📅 All Events'}</h2>
        </div>`;

    // Search + filter bar
    html += `
        <div class="filter-row">
            <input type="text" id="event-search" class="glass-input" placeholder="🔍 Search events..."
                   oninput="applyEventFilters()" style="background:white;color:#333;border:1px solid #ddd; max-width:260px">
            <select id="filter-course" class="glass-input modern-select" onchange="applyEventFilters()" style="background:white;color:#333;border:1px solid #ddd; max-width:220px">
                <option value="">All Courses</option>
                ${courseOptions}
            </select>
            <select id="filter-college" class="glass-input modern-select" onchange="applyEventFilters()" style="background:white;color:#333;border:1px solid #ddd; max-width:220px">
                <option value="">All Colleges</option>
                ${collegeOptions}
            </select>
        </div>
    `;

    html += '<div class="events-view" id="events-list">';

    for (const ev of filtered) {
        const d = new Date(ev.date).toDateString();
        const isPast = new Date(ev.date) < today;
        const branches = ev.target_branches || [];
        const colleges = ev.target_colleges || [];
        const badgesHtml = [
            ...branches.map(b => `<span style="background:#764ba2;color:#fff;padding:3px 10px;border-radius:20px;font-size:0.75rem;margin:2px">${b}</span>`),
            ...colleges.map(c => `<span style="background:#4A90E2;color:#fff;padding:3px 10px;border-radius:20px;font-size:0.75rem;margin:2px">${c}</span>`)
        ].join('');
        const mainBadges = `
            <span class="pill">${ev.course || 'All Courses'}</span>
            <span class="pill pill-secondary">${ev.college || 'All Colleges'}</span>
        `;

        const isRegistered = myRegisteredEventIds.has(ev.id);
        let actionBtns = '';
        if (currentUser.role === 'student' && !isPast) {
            actionBtns = `<button class="btn-primary ${isRegistered ? 'btn-registered' : ''}" data-event="${ev.id}" onclick="registerEvent(${ev.id})" ${isRegistered ? 'disabled' : ''}>${isRegistered ? 'Registered' : 'Register'}</button>`;
        }
        if (currentUser.role === 'admin') {
            actionBtns = `
                <button class="btn-primary" onclick="viewEventRegs(${ev.id})" style="margin-right:8px" title="View Registrations">👩‍🎓 Regs</button>
                <button class="btn-primary" style="background:var(--danger-color)" onclick="deleteEvent(${ev.id})">🗑️ Delete</button>
            `;
        }

        const imageHtml = ev.image ? `<div class="event-thumb"><img src="${ev.image}" alt="${ev.title}"></div>` : '';

        html += `
            <div class="dash-card event-card-item" style="margin-bottom:1rem" data-title="${ev.title.toLowerCase()}" data-course="${(ev.course || '').toLowerCase()}" data-college="${(ev.college || '').toLowerCase()}">
                <div style="display:flex; gap:14px; align-items:flex-start; flex-wrap:wrap">
                    ${imageHtml}
                    <div style="flex:1; min-width:220px">
                        <h3>${ev.title} ${isPast ? '<span style="font-size:0.75rem;background:#ff4d4f;color:#fff;padding:2px 10px;border-radius:12px">PAST</span>' : '<span style="font-size:0.75rem;background:#00c853;color:#fff;padding:2px 10px;border-radius:12px">UPCOMING</span>'}</h3>
                        <p class="muted">${d} • ${ev.time} • ${ev.venue}</p>
                        <p style="margin-top:5px">${ev.description || ''}</p>
                        <div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px">${mainBadges} ${badgesHtml}</div>
                        <p class="muted" style="margin-top:6px"><small>Organizer: ${ev.organizer} | Capacity: ${ev.capacity}</small></p>
                    </div>
                    <div style="display:flex; gap:8px; align-items:center; flex-shrink:0">
                        ${actionBtns}
                    </div>
                </div>
            </div>
        `;
    }

    html += '</div>';
    container.innerHTML = html;
    applyEventFilters();
}

// Search + filter for event browsing
window.applyEventFilters = function () {
    const q = (document.getElementById('event-search')?.value || '').toLowerCase();
    const course = (document.getElementById('filter-course')?.value || '').toLowerCase();
    const college = (document.getElementById('filter-college')?.value || '').toLowerCase();

    document.querySelectorAll('.event-card-item').forEach(card => {
        const title = card.getAttribute('data-title');
        const cardCourse = card.getAttribute('data-course');
        const cardCollege = card.getAttribute('data-college');
        const matchesTitle = title.includes(q);
        const matchesCourse = !course || cardCourse === course;
        const matchesCollege = !college || cardCollege === college;
        card.style.display = (matchesTitle && matchesCourse && matchesCollege) ? 'block' : 'none';
    });
};


/* ============================================================
   CREATE / ADD EVENT (Admin + Organizer)
   ============================================================ */

async function renderCreateEvent(container) {
    setLoading(true, 'Loading event form...');
    if (!lookupCache.courses.length || !lookupCache.colleges.length) {
        await loadLookups();
    }
    setLoading(false);

    const courseOptions = lookupCache.courses.map(b => `<option value="${b}">${b}</option>`).join('');
    const collegeOptions = lookupCache.colleges.map(c => `<option value="${c}">${c}</option>`).join('');

    container.innerHTML = `
        <div class="view-header">
           
            <h2>➕ ${currentUser.role === 'admin' ? 'Add' : 'Create'} New Event</h2>
        </div>
        <div class="dash-card" style="max-width: 760px; margin: 0 auto;">
            <form id="create-event-form" onsubmit="handleCreateEvent(event)">
                <div class="input-group">
                    <label class="muted">Event Title *</label>
                    <input type="text" id="ev-title" class="glass-input" placeholder="e.g., Annual Tech Fest" required
                           style="background:white; color:#333; border:1px solid #ddd">
                </div>
                <div style="display:flex; gap:15px; flex-wrap:wrap">
                    <div class="input-group" style="flex:1; min-width:200px">
                        <label class="muted">Date *</label>
                        <input type="date" id="ev-date" class="glass-input" required
                               style="background:white; color:#333; border:1px solid #ddd">
                    </div>
                    <div class="input-group" style="flex:1; min-width:200px">
                        <label class="muted">Time *</label>
                        <input type="time" id="ev-time" class="glass-input" required
                               style="background:white; color:#333; border:1px solid #ddd">
                    </div>
                </div>
                <div style="display:flex; gap:15px; flex-wrap:wrap">
                    <div class="input-group" style="flex:1; min-width:200px">
                        <label class="muted">Venue *</label>
                        <input type="text" id="ev-venue" class="glass-input" placeholder="e.g., Main Auditorium" required
                               style="background:white; color:#333; border:1px solid #ddd">
                    </div>
                    <div class="input-group" style="flex:1; min-width:200px">
                        <label class="muted">Capacity *</label>
                        <input type="number" id="ev-capacity" class="glass-input" required value="100" min="1"
                               style="background:white; color:#333; border:1px solid #ddd">
                    </div>
                </div>
                <div style="display:flex; gap:15px; flex-wrap:wrap">
                    <div class="input-group" style="flex:1; min-width:200px">
                        <label class="muted">Course *</label>
                        <select id="ev-course" class="glass-input modern-select" required
                                style="background:white; color:#333; border:1px solid #ddd">
                            <option value="">Select course</option>
                            ${courseOptions}
                        </select>
                    </div>
                    <div class="input-group" style="flex:1; min-width:200px">
                        <label class="muted">College *</label>
                        <select id="ev-college" class="glass-input modern-select" required
                                style="background:white; color:#333; border:1px solid #ddd">
                            <option value="">Select college</option>
                            ${collegeOptions}
                        </select>
                    </div>
                </div>
                
               
                
                <div class="input-group">
                    <label class="muted">Description</label>
                    <textarea id="ev-desc" class="glass-input" rows="4" placeholder="Describe the event details..."
                               style="background:white; color:#333; border:1px solid #ddd"></textarea>
                </div>
                <div class="input-group">
                    
                    <input type="file" id="ev-image-file" accept="image/*" class="glass-input"
                           style="background:white; color:#333; border:1px dashed #cbd5e1"
                           onchange="handleImageUpload(event)">
                    <div id="ev-image-preview" style="margin-top:10px;"></div>
                </div>
                <button type="submit" class="btn-primary w-100 mt-2" style="font-size:1.1rem; padding:1rem">
                    🚀 Publish Event
                </button>
            </form>
        </div>
    `;
}

window.handleCreateEvent = async function (e) {
    e.preventDefault();
    const title = document.getElementById('ev-title').value.trim();
    const date = document.getElementById('ev-date').value;
    const time = document.getElementById('ev-time').value;
    const venue = document.getElementById('ev-venue').value.trim();
    const capacity = parseInt(document.getElementById('ev-capacity').value);
    const description = document.getElementById('ev-desc').value.trim();
    const image = document.getElementById('ev-image-file')?.dataset.base64 || '';
    const course = document.getElementById('ev-course').value;
    const college = document.getElementById('ev-college').value;
    const target_branches = [course].filter(Boolean);
    const target_colleges = [college].filter(Boolean);

    if (!title || !date || !time || !venue) return alert('Please fill all required fields.');
    if (capacity < 1) return alert('Capacity must be at least 1.');
    if (!course || !college) return alert('Please select course and college.');

    const data = {
        title, date, time, venue, capacity, description, image,
        organizer: currentUser.username,
        course,
        college,
        target_branches,
        target_colleges
    };

    try {
        const res = await api.createEvent(data);
        if (res.success) {
            showToast('Event created and notifications triggered.');
            renderView(currentUser.role === 'organizer' ? 'My Events' : 'All Events');
        } else {
            showToast('Failed to create event: ' + (res.message || res.error), 'error');
        }
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

window.handleImageUpload = function (evt) {
    const file = evt.target.files?.[0];
    const preview = document.getElementById('ev-image-preview');
    if (!file) {
        evt.target.dataset.base64 = '';
        preview.innerHTML = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        const base64 = reader.result;
        evt.target.dataset.base64 = base64;
        preview.innerHTML = `<div class="event-thumb"><img src="${base64}" alt="Event preview"></div>`;
    };
    reader.readAsDataURL(file);
};


/* ============================================================
   MY EVENTS — Organizer
   ============================================================ */

async function renderMyEvents(container) {
    const events = await api.getEvents();
    const myEvents = events.filter(e => e.organizer === currentUser.username);

    if (myEvents.length === 0) {
        container.innerHTML = `
            <div class="dash-card text-center">
                <p class="muted mb-2">You haven't created any events yet.</p>
                <button class="btn-primary" onclick="navigateTo('Create Event')">➕ Create Your First Event</button>
            </div>`;
        return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let html = `
        <div class="view-header">
            <h2 class="mb-3">📅 My Events</h2>
        </div>
        <div class="events-view">`;

    for (const ev of myEvents) {
        const d = new Date(ev.date).toDateString();
        const isPast = new Date(ev.date) < today;
        const branches = ev.target_branches || [];
        const colleges = ev.target_colleges || [];
        const badgesHtml = [
            ...branches.map(b => `<span style="background:#764ba2;color:#fff;padding:3px 10px;border-radius:20px;font-size:0.75rem;margin:2px">${b}</span>`),
            ...colleges.map(c => `<span style="background:#4A90E2;color:#fff;padding:3px 10px;border-radius:20px;font-size:0.75rem;margin:2px">${c}</span>`)
        ].join('');
        const imageHtml = ev.image ? `<div class="event-thumb"><img src="${ev.image}" alt="${ev.title}"></div>` : '';

        html += `
            <div class="dash-card" style="margin-bottom:1rem; ${isPast ? 'opacity:0.7' : ''}">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px">
                    ${imageHtml}
                    <div style="flex:1; min-width:240px">
                        <h3>${ev.title}
                            ${isPast ? '<span style="font-size:0.75rem;background:#ff4d4f;color:#fff;padding:2px 10px;border-radius:12px">PAST</span>' : '<span style="font-size:0.75rem;background:#00c853;color:#fff;padding:2px 10px;border-radius:12px">ACTIVE</span>'}
                        </h3>
                        <p class="muted">${d} • ${ev.time} • ${ev.venue}</p>
                        <p style="margin-top:4px">${ev.description || ''}</p>
                        <div style="margin-top:6px">${badgesHtml}</div>
                        <p class="muted" style="margin-top:4px"><small>Capacity: ${ev.capacity}</small></p>
                    </div>
                    <div style="display:flex; gap:8px; align-items:center; flex-shrink:0; flex-wrap:wrap">
                        <button class="btn-primary" onclick="viewEventRegs(${ev.id})" style="font-size:0.9rem">👩‍🎓 View Regs</button>
                        <button class="btn-primary" style="background:var(--danger-color); font-size:0.9rem" onclick="deleteEvent(${ev.id})">🗑️ Delete</button>
                    </div>
                </div>
            </div>
        `;
    }

    html += '</div>';
    container.innerHTML = html;
}


/* ============================================================
   VIEW EVENT REGISTRATIONS (Admin/Organizer popup)
   ============================================================ */

window.viewEventRegs = async function (eventId) {
    try {
        const regs = await api.getRegistrationsByEvent(eventId);

        const content = document.getElementById('content-area');

        if (regs.length === 0) {
            content.innerHTML = `
                <div class="dash-card text-center">
                    <h3 class="mb-2">📋 Event Registrations</h3>
                    <p class="muted">No students have registered for this event yet.</p>
                    <button class="btn-primary mt-2" onclick="history.back() || renderView('All Events')">← Back</button>
                </div>`;
            return;
        }

        let html = `
            <div class="view-header">
                <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
                <h2 class="mb-3">📋 Event Registrations <span class="muted" style="font-size:0.9rem">(${regs.length} registered)</span></h2>
            </div>
            <button class="btn-primary mb-3" onclick="renderView('${currentUser.role === 'admin' ? 'All Events' : 'My Events'}')">← Back to List</button>
            <div class="dash-card">
                <div style="overflow-x:auto">
                    <table style="width:100%; border-collapse:collapse; font-size:0.95rem">
                        <thead>
                            <tr style="border-bottom:2px solid rgba(0,0,0,0.1); text-align:left">
                                <th style="padding:10px">#</th>
                                <th style="padding:10px">Name</th>
                                <th style="padding:10px">Username</th>
                                <th style="padding:10px">Email</th>
                                <th style="padding:10px">Phone</th>
                                <th style="padding:10px">Branch</th>
                                <th style="padding:10px">College</th>
                                <th style="padding:10px">Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${regs.map((r, i) => {
            const avatarSrc = r.user_profile_image || r.user_photo || getDefaultAvatarDataUri(r.user_name);
            return `
                                    <tr style="border-bottom:1px solid rgba(0,0,0,0.05)">
                                        <td style="padding:10px">${i + 1}</td>
                                        <td style="padding:10px; display:flex; align-items:center; gap:8px">
                                            <img src="${avatarSrc}" style="width:32px; height:32px; border-radius:50%; object-fit:cover; border:1px solid #ddd">
                                            <strong>${r.user_name}</strong>
                                        </td>
                                        <td style="padding:10px">${r.username}</td>
                                        <td style="padding:10px">${r.user_email || '-'}</td>
                                        <td style="padding:10px">${r.user_phone || '-'}</td>
                                        <td style="padding:10px">${r.user_branch || '-'}</td>
                                        <td style="padding:10px">${r.user_college || '-'}</td>
                                        <td style="padding:10px">${new Date(r.created_at).toLocaleString()}</td>
                                    </tr>
                                `;
        }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        content.innerHTML = html;
    } catch (err) {
        alert('Error: ' + err.message);
    }
}


/* ============================================================
   MY REGISTRATIONS (Student + Organizer)
   ============================================================ */

async function renderMyRegistrations(container) {
    const regs = currentUser.role === 'student'
        ? await api.getRegistrationsByUser(currentUser.username)
        : await api.getRegistrations();

    if (currentUser.role === 'organizer') {
        // Show registrations for organizer's events
        const events = await api.getEvents();
        const myEventIds = events.filter(e => e.organizer === currentUser.username).map(e => e.id);
        const myRegs = regs.filter(r => myEventIds.includes(r.event_id));

        if (myRegs.length === 0) {
            container.innerHTML = '<div class="dash-card text-center"><p class="muted">No students have registered for your events yet.</p></div>';
            return;
        }

        // Group by event
        const grouped = {};
        myRegs.forEach(r => {
            if (!grouped[r.event_title]) grouped[r.event_title] = [];
            grouped[r.event_title].push(r);
        });

        let html = '<h2 class="mb-3">👩‍🎓 Registrations for Your Events</h2>';
        for (const evTitle in grouped) {
            const students = grouped[evTitle];
            html += `
                <div class="dash-card" style="margin-bottom:1.5rem">
                    <h3 style="color:var(--primary-color); margin-bottom:1rem">📅 ${evTitle} (${students.length})</h3>
                    ${students.map((s, i) => `
                         <div style="padding:10px 0; border-bottom:1px solid rgba(0,0,0,0.05); display:flex; justify-content:space-between; align-items:center">
                             <div style="display:flex; align-items:center; gap:12px">
                                 <img src="${s.user_profile_image || s.user_photo || getDefaultAvatarDataUri(s.user_name)}" style="width:36px; height:36px; border-radius:50%; object-fit:cover; border:1px solid #eee">
                                 <div>
                                     <strong>${i + 1}. ${s.user_name}</strong>
                                     <div class="muted" style="font-size:0.85rem">${s.user_email || ''} • ${s.user_phone || ''}</div>
                                 </div>
                             </div>
                             <span class="muted" style="font-size:0.8rem">${new Date(s.created_at).toLocaleDateString()}</span>
                         </div>
                    `).join('')}
                </div>
            `;
        }
        container.innerHTML = html;
        return;
    }

    // Student view
    const myRegs = regs.filter(r => r.username === currentUser.username);
    if (myRegs.length === 0) {
        container.innerHTML = `
            <div class="dash-card text-center">
                <p class="muted mb-2">You haven't registered for any events yet.</p>
                <button class="btn-primary" onclick="navigateTo('Browse Events')">📅 Browse Events</button>
            </div>`;
        return;
    }

    let html = `
        <div class="view-header">
            <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
            <h2 class="mb-3">🎟️ My Registrations</h2>
        </div>
        <div class="events-view">`;
    myRegs.forEach(r => {
        html += `
            <div class="dash-card" style="margin-bottom:1rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px">
                <div style="display:flex; align-items:center; gap:14px">
                    <div style="position:relative">
                        ${r.event_image ? `<div class="event-thumb" style="width:64px; height:64px; border-radius:8px; overflow:hidden"><img src="${r.event_image}" alt="${r.event_title}"></div>` : ''}
                        <img src="${r.user_profile_image || r.user_photo || getDefaultAvatarDataUri(r.user_name)}" 
                             style="width:28px; height:28px; border-radius:50%; border:2px solid #fff; position:absolute; bottom:-6px; right:-6px; box-shadow:0 2px 4px rgba(0,0,0,0.1)">
                    </div>
                    <div>
                        <h3>${r.event_title}</h3>
                        <p class="muted">${new Date(r.event_date).toDateString()} • ${r.event_time} • ${r.event_venue}</p>
                        <p class="muted" style="margin-top:4px"><small>Status: Registered • ${new Date(r.created_at).toLocaleDateString()}</small></p>
                    </div>
                </div>
                <button class="btn-primary" style="background:var(--danger-color)" onclick="cancelRegistration(${r.event_id})">❌ Cancel</button>
            </div>
        `;
    });
    html += '</div>';
    container.innerHTML = html;
}


/* ============================================================
   EVENT ACTIONS
   ============================================================ */

window.registerEvent = async function (id) {
    try {
        const res = await api.registerForEvent(id, currentUser.username);
        if (res.success) {
            myRegisteredEventIds.add(id);
            const btn = document.querySelector(`button[data-event="${id}"]`);
            if (btn) {
                btn.innerText = 'Registered';
                btn.classList.add('btn-registered');
                btn.disabled = true;
            }
            showToast('Registered successfully');
        } else {
            showToast(res.message || 'Registration failed', 'error');
        }
    } catch (err) { showToast('Error: ' + err.message, 'error'); }
}

window.deleteEvent = async function (id) {
    if (!confirm('Are you sure you want to delete this event? This action cannot be undone.')) return;
    try {
        await api.deleteEvent(id);
        showToast('Event deleted successfully.');
        renderView(currentUser.role === 'admin' ? 'All Events' : 'My Events');
    } catch (err) { showToast('Error: ' + err.message, 'error'); }
}

window.cancelRegistration = async function (eventId) {
    if (!confirm('Cancel your registration for this event?')) return;
    try {
        await api.cancelRegistration(eventId, currentUser.username);
        myRegisteredEventIds.delete(eventId);
        showToast('Registration cancelled');
        renderView('My Registrations');
    } catch (err) { showToast(err.message, 'error'); }
}

window.navigateTo = function (viewName) {
    document.querySelectorAll('.nav-links li').forEach(el => {
        el.classList.remove('active');
        if (el.textContent.includes(viewName)) el.classList.add('active');
    });
    renderView(viewName);
}


/* ============================================================
   SMART SUGGESTIONS (Organizer)
   ============================================================ */

function renderSmartSuggestions(container) {
    const currentMonth = new Date().getMonth();
    let suggestions = [];

    // Indian festival-based suggestions
    if (currentMonth === 0) suggestions.push({ title: 'Republic Day Celebration', desc: 'Cultural programs and patriotic activities' });
    if (currentMonth === 1) suggestions.push({ title: 'Vasant Panchami Festival', desc: 'Spring celebration with art & music' });
    if (currentMonth === 2 || currentMonth === 3) {
        suggestions.push({ title: 'Holi Colors Fest 🎨', desc: 'Celebrate colors, music and dance!' });
        suggestions.push({ title: 'Spring Tech Marathon', desc: 'Hackathon + coding challenges' });
    }
    if (currentMonth === 3 || currentMonth === 4) suggestions.push({ title: 'Annual Sports Week ⚽', desc: 'Inter-department sports competition' });
    if (currentMonth === 7) suggestions.push({ title: 'Independence Day Cultural Program', desc: 'Patriotic celebrations & competitions' });
    if (currentMonth === 8 || currentMonth === 9) {
        suggestions.push({ title: 'Navratri Garba Night 💃', desc: 'Traditional dance and celebration' });
        suggestions.push({ title: 'Dussehra Festival', desc: 'Drama and cultural performances' });
    }
    if (currentMonth === 9 || currentMonth === 10) {
        suggestions.push({ title: 'Diwali Cultural Night 🪔', desc: 'Grand Diwali celebration with lights, dance & food' });
    }
    if (currentMonth === 11) suggestions.push({ title: 'Christmas Carnival 🎄', desc: 'Fun games, secret santa & performances' });

    // Always available suggestions
    suggestions.push(
        { title: 'Campus Hackathon 2026 💻', desc: '24-hour coding competition' },
        { title: 'Alumni Meetup', desc: 'Annual alumni networking event' },
        { title: 'Career Guidance Seminar', desc: 'Industry experts share career advice' },
        { title: 'Inter-College Tech Fest', desc: 'Technical project showcase and competitions' },
        { title: 'Cultural Night', desc: 'Music, dance, drama performances' },
        { title: 'Workshop: AI & ML', desc: 'Hands-on workshop on Artificial Intelligence' }
    );

    container.innerHTML = `
        <div class="view-header">
            <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
            <h2 class="mb-3">💡 Smart Event Suggestions</h2>
        </div>
        <p class="muted mb-3">AI-powered suggestions based on the current month, Indian festivals, and trending event types. Click "Use This" to pre-fill the event creation form.</p>
        <div class="dashboard-grid">
            ${suggestions.map(s => `
                <div class="dash-card" style="border-left: 4px solid var(--primary-color); transition: transform 0.3s" onmouseenter="this.style.transform='translateY(-5px)'" onmouseleave="this.style.transform='translateY(0)'">
                    <h3>${s.title}</h3>
                    <p class="muted" style="margin-top:4px">${s.desc}</p>
                    <button class="btn-primary mt-2" onclick="prefillEvent('${s.title.replace(/'/g, "\\'")}', '${s.desc.replace(/'/g, "\\'")}')">Use This →</button>
                </div>
            `).join('')}
        </div>
    `;
}

window.prefillEvent = function (title, desc) {
    document.querySelectorAll('.nav-links li').forEach(el => {
        el.classList.remove('active');
        if (el.textContent.includes('Create Event')) el.classList.add('active');
    });
    renderCreateEvent(document.getElementById('content-area')).then(() => {
        setTimeout(() => {
            document.getElementById('ev-title').value = title;
            if (desc) document.getElementById('ev-desc').value = desc;
        }, 50);
    });
}


/* ============================================================
   PROFILE (Student)
   ============================================================ */

async function renderProfile(container) {
    await refreshCurrentProfile();
    const avatarSrc = getProfileImageSrc();
    const hasImage = !!(currentUser.profile_image || currentUser.photo);

    container.innerHTML = `
        <div class="view-header">
            <button class="back-btn" onclick="goBack()" title="Back to Dashboard"><i class="fas fa-arrow-left"></i></button>
            <h2 class="mb-3">My Profile</h2>
        </div>
        <div class="profile-card dash-card">
            <div class="profile-hero">
                <div class="profile-image-wrap">
                    <img id="profile-preview" class="profile-image" src="${avatarSrc}" alt="${currentUser.name} profile image">
                    <label class="profile-change-fab" for="profile-image-input" title="Change profile picture">
                        <i class="fas fa-camera"></i>
                    </label>
                </div>
                <div>
                    <h2 style="margin-bottom:4px">${currentUser.name}</h2>
                    <p class="profile-role">${currentUser.role.toUpperCase()}</p>
                    <p class="muted mt-2">Personalize your account with a profile photo.</p>
                </div>
            </div>
            
            <div class="profile-upload-panel">
                <input type="file" id="profile-image-input" accept="image/png,image/jpeg" hidden onchange="previewProfileImage(event)">
                <button class="btn-primary" type="button" onclick="document.getElementById('profile-image-input').click()">
                    <i class="fas fa-image"></i>&nbsp; Select Photo
                </button>
                <button class="btn-primary profile-save-btn" id="profile-upload-btn" type="button" onclick="uploadSelectedProfileImage()" disabled>
                    <i class="fas fa-check"></i>&nbsp; Save Changes
                </button>
                ${hasImage ? `
                    <button class="btn-primary" style="background:var(--danger-color)" type="button" onclick="removeSelectedProfileImage()">
                        <i class="fas fa-trash"></i>&nbsp; Remove
                    </button>
                ` : ''}
                <div id="profile-upload-status" class="muted" style="width:100%; margin-top:8px"></div>
            </div>

            <div class="profile-details">
                <div><strong>Username</strong><span>${currentUser.username}</span></div>
                <div><strong>Email</strong><span>${currentUser.email || 'N/A'}</span></div>
                <div><strong>Phone</strong><span>${currentUser.phone || 'N/A'}</span></div>
                <div><strong>Branch/Course</strong><span>${currentUser.branch || 'N/A'}</span></div>
                <div><strong>College</strong><span>${currentUser.college || 'N/A'}</span></div>
            </div>
        </div>
    `;
    updateProfileImages();
}

window.previewProfileImage = function (event) {
    const file = event.target.files?.[0];
    const status = document.getElementById('profile-upload-status');
    const uploadBtn = document.getElementById('profile-upload-btn');

    if (!file) {
        if (uploadBtn) uploadBtn.disabled = true;
        return;
    }

    const allowedTypes = ['image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
        event.target.value = '';
        if (uploadBtn) uploadBtn.disabled = true;
        if (status) status.textContent = 'Only JPG, JPEG, and PNG files are allowed.';
        showToast('Only JPG, JPEG, and PNG files are allowed.', 'error');
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        event.target.value = '';
        if (uploadBtn) uploadBtn.disabled = true;
        if (status) status.textContent = 'Image must be 2MB or smaller.';
        showToast('Image must be 2MB or smaller.', 'error');
        return;
    }

    const preview = document.getElementById('profile-preview');
    if (preview) preview.src = URL.createObjectURL(file);
    if (uploadBtn) uploadBtn.disabled = false;
    if (status) status.textContent = file.name + ' ready to upload.';
}

window.uploadSelectedProfileImage = async function () {
    const input = document.getElementById('profile-image-input');
    const status = document.getElementById('profile-upload-status');
    const uploadBtn = document.getElementById('profile-upload-btn');
    const file = input?.files?.[0];

    if (!file) return showToast('Choose an image first.', 'error');

    try {
        if (uploadBtn) {
            uploadBtn.disabled = true;
            uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>&nbsp; Uploading...';
        }
        if (status) status.textContent = 'Uploading to server...';

        const res = await api.uploadProfileImage(file);
        currentUser = { ...currentUser, ...res.user };
        localStorage.setItem('currentUser', JSON.stringify(currentUser));

        updateProfileImages();

        const preview = document.getElementById('profile-preview');
        if (preview) preview.src = getProfileImageSrc();

        if (status) status.textContent = 'Profile photo updated successfully!';
        showToast('Profile image updated successfully.');

        if (input) input.value = '';

        // Refresh the view to update UI elements (like the Remove button)
        renderView('Profile');
    } catch (err) {
        if (uploadBtn) {
            uploadBtn.disabled = false;
            uploadBtn.innerHTML = '<i class="fas fa-check"></i>&nbsp; Save Changes';
        }
        if (status) status.textContent = 'Error: ' + err.message;
        showToast(err.message, 'error');
    }
}

window.removeSelectedProfileImage = async function () {
    if (!confirm('Are you sure you want to remove your profile picture?')) return;

    const status = document.getElementById('profile-upload-status');
    const uploadBtn = document.getElementById('profile-upload-btn');

    try {
        if (status) status.textContent = 'Removing...';
        const res = await api.removeProfileImage();

        currentUser = { ...currentUser, ...res.user };
        localStorage.setItem('currentUser', JSON.stringify(currentUser));

        updateProfileImages();

        const preview = document.getElementById('profile-preview');
        if (preview) preview.src = getProfileImageSrc();

        if (status) status.textContent = 'Profile photo removed.';
        showToast('Profile image removed.');

        renderView('Profile');
    } catch (err) {
        if (status) status.textContent = err.message;
        showToast(err.message, 'error');
    }
}

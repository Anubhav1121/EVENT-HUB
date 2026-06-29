const API_URL = '/api';

function getAuthHeaders() {
    const token = localStorage.getItem('authToken');
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handleResponse(res) {
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || `Server Error: ${res.status}`);
        return data;
    }
    if (!res.ok) throw new Error(`Server Error: ${res.status}`);
    return {};
}

const api = {
    async login(username, password, role) {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password, role })
        });
        return handleResponse(res);
    },

    async register(data) {
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    async getLookups() {
        const res = await fetch(`${API_URL}/meta/lookups`);
        return handleResponse(res);
    },

    async getEvents() {
        const res = await fetch(`${API_URL}/events`);
        return handleResponse(res);
    },

    async createEvent(data) {
        const res = await fetch(`${API_URL}/events`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    async deleteEvent(id) {
        const res = await fetch(`${API_URL}/events/${id}`, { method: 'DELETE' });
        return handleResponse(res);
    },

    async getRegistrations() {
        const res = await fetch(`${API_URL}/registrations`);
        return handleResponse(res);
    },

    async getRegistrationsByEvent(eventId) {
        const res = await fetch(`${API_URL}/registrations/event/${eventId}`);
        return handleResponse(res);
    },

    async getRegistrationsByUser(username) {
        const res = await fetch(`${API_URL}/registrations/user/${username}`);
        return handleResponse(res);
    },

    async registerForEvent(event_id, username) {
        const res = await fetch(`${API_URL}/registrations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event_id, username })
        });
        return handleResponse(res);
    },

    async cancelRegistration(event_id, username) {
        const res = await fetch(`${API_URL}/registrations/${event_id}/${username}`, { method: 'DELETE' });
        return handleResponse(res);
    },

    async getStats() {
        const res = await fetch(`${API_URL}/stats`);
        return handleResponse(res);
    },

    async getProfile(username) {
        const res = await fetch(`${API_URL}/profile/${encodeURIComponent(username)}`, {
            headers: getAuthHeaders()
        });
        return handleResponse(res);
    },

    async uploadProfileImage(file) {
        const formData = new FormData();
        formData.append('profileImage', file);
        const res = await fetch(`${API_URL}/upload-profile-image`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: formData
        });
        return handleResponse(res);
    },

    async removeProfileImage() {
        const res = await fetch(`${API_URL}/upload-profile-image`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        return handleResponse(res);
    }
};

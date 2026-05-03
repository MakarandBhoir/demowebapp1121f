// Centralized API helpers keep the base URL and fetch handling in one place.
(function () {
    const BASE_URL = "https://demowebapp1121.azurewebsites.net";

    async function request(path, options) {
        const response = await fetch(`${BASE_URL}${path}`, {
            headers: {
                "Content-Type": "application/json",
                ...(options && options.headers ? options.headers : {}),
            },
            ...options,
        });

        const raw = await response.text();
        const payload = raw ? safeParseJson(raw) : null;

        if (!response.ok) {
            const error = new Error(extractErrorMessage(payload, response.status));
            error.status = response.status;
            error.payload = payload ?? raw;
            throw error;
        }

        return payload;
    }

    function safeParseJson(text) {
        try {
            return JSON.parse(text);
        } catch {
            return text;
        }
    }

    function extractErrorMessage(payload, status) {
        if (!payload) {
            return `Request failed with status ${status}.`;
        }

        if (typeof payload === "string") {
            return payload;
        }

        return payload.message || payload.error || `Request failed with status ${status}.`;
    }

    async function getUsers() {
        return request("/users", { method: "GET" });
    }

    async function getUserById(id) {
        return request(`/users/${id}`, { method: "GET" });
    }

    async function createUser(data) {
        return request("/users", {
            method: "POST",
            body: JSON.stringify(data),
        });
    }

    async function updateUser(id, data) {
        return request(`/users/${id}`, {
            method: "PUT",
            body: JSON.stringify(data),
        });
    }

    async function deleteUser(id) {
        return request(`/users/${id}`, { method: "DELETE" });
    }

    window.userApi = {
        BASE_URL,
        getUsers,
        getUserById,
        createUser,
        updateUser,
        deleteUser,
    };
})();
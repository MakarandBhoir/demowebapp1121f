// The app is intentionally framework-free and uses a small state object to drive UI updates.
(function () {
    const state = {
        users: [],
        filteredUsers: [],
        currentView: "home",
        currentPage: 1,
        pageSize: 5,
        sortField: "name",
        sortDirection: "asc",
        pendingDeleteId: null,
        isSubmitting: false,
    };

    const elements = {
        navLinks: document.querySelectorAll(".nav-link"),
        sections: document.querySelectorAll(".view-section"),
        themeToggle: document.getElementById("themeToggle"),
        dashboardRefreshBtn: document.getElementById("dashboardRefreshBtn"),
        totalUsersValue: document.getElementById("totalUsersValue"),
        activeUsersValue: document.getElementById("activeUsersValue"),
        adminUsersValue: document.getElementById("adminUsersValue"),
        searchableUsersValue: document.getElementById("searchableUsersValue"),
        lastRefreshValue: document.getElementById("lastRefreshValue"),
        apiErrorOutput: document.getElementById("apiErrorOutput"),
        searchInput: document.getElementById("searchInput"),
        refreshUsersBtn: document.getElementById("refreshUsersBtn"),
        tableLoader: document.getElementById("tableLoader"),
        usersTableBody: document.getElementById("usersTableBody"),
        paginationInfo: document.getElementById("paginationInfo"),
        prevPageBtn: document.getElementById("prevPageBtn"),
        nextPageBtn: document.getElementById("nextPageBtn"),
        sortField: document.getElementById("sortField"),
        sortDirectionBtn: document.getElementById("sortDirectionBtn"),
        userForm: document.getElementById("userForm"),
        userId: document.getElementById("userId"),
        nameInput: document.getElementById("nameInput"),
        emailInput: document.getElementById("emailInput"),
        passwordInput: document.getElementById("passwordInput"),
        roleInput: document.getElementById("roleInput"),
        submitBtn: document.getElementById("submitBtn"),
        resetBtn: document.getElementById("resetBtn"),
        formTitle: document.getElementById("formTitle"),
        formMessage: document.getElementById("formMessage"),
        toastContainer: document.getElementById("toastContainer"),
        confirmModal: document.getElementById("confirmModal"),
        confirmText: document.getElementById("confirmText"),
        cancelDeleteBtn: document.getElementById("cancelDeleteBtn"),
        confirmDeleteBtn: document.getElementById("confirmDeleteBtn"),
    };

    document.addEventListener("DOMContentLoaded", init);

    function init() {
        bindEvents();
        restoreTheme();
        switchView("home");
        loadUsers();
    }

    function bindEvents() {
        elements.navLinks.forEach((link) => {
            link.addEventListener("click", () => switchView(link.dataset.route));
        });

        elements.themeToggle.addEventListener("click", toggleTheme);
        elements.dashboardRefreshBtn.addEventListener("click", loadUsers);
        elements.refreshUsersBtn.addEventListener("click", loadUsers);
        elements.searchInput.addEventListener("input", handleSearch);
        elements.sortField.addEventListener("change", handleSortFieldChange);
        elements.sortDirectionBtn.addEventListener("click", toggleSortDirection);
        elements.prevPageBtn.addEventListener("click", () => changePage(-1));
        elements.nextPageBtn.addEventListener("click", () => changePage(1));
        elements.userForm.addEventListener("submit", handleFormSubmit);
        elements.resetBtn.addEventListener("click", resetForm);
        elements.cancelDeleteBtn.addEventListener("click", closeDeleteModal);
        elements.confirmDeleteBtn.addEventListener("click", confirmDelete);
        elements.confirmModal.addEventListener("click", (event) => {
            if (event.target.dataset.closeModal === "true") {
                closeDeleteModal();
            }
        });
    }

    function switchView(view) {
        state.currentView = view;

        elements.navLinks.forEach((link) => {
            link.classList.toggle("is-active", link.dataset.route === view);
        });

        elements.sections.forEach((section) => {
            section.classList.toggle("is-active", section.dataset.view === view);
        });
    }

    async function loadUsers() {
        setTableLoading(true);
        disableActionButtons(true);

        try {
            const users = await window.userApi.getUsers();
            state.users = Array.isArray(users) ? users : [];
            applyFiltersAndSorting();
            updateDashboard();
            updateLastRefresh();
            writeApiError("No API errors captured.");
        } catch (error) {
            handleApiFailure(error, "Unable to load users.");
            state.users = [];
            applyFiltersAndSorting();
            updateDashboard();
        } finally {
            setTableLoading(false);
            disableActionButtons(false);
        }
    }

    function applyFiltersAndSorting() {
        const query = elements.searchInput.value.trim().toLowerCase();

        state.filteredUsers = state.users
            .filter((user) => {
                if (!query) {
                    return true;
                }

                return [user.name, user.email, user.role, String(user.id)]
                    .filter(Boolean)
                    .some((value) => value.toLowerCase().includes(query));
            })
            .sort((left, right) => compareValues(left[state.sortField], right[state.sortField], state.sortDirection));

        const totalPages = Math.max(1, Math.ceil(state.filteredUsers.length / state.pageSize));
        state.currentPage = Math.min(state.currentPage, totalPages);
        renderUsersTable();
        updatePagination();
    }

    function compareValues(left, right, direction) {
        const a = String(left || "").toLowerCase();
        const b = String(right || "").toLowerCase();
        const result = a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
        return direction === "asc" ? result : -result;
    }

    function renderUsersTable() {
        const pageUsers = getPaginatedUsers();

        if (!pageUsers.length) {
            elements.usersTableBody.innerHTML = '<tr><td colspan="5" class="empty-state-cell">No matching users found.</td></tr>';
            return;
        }

        elements.usersTableBody.innerHTML = pageUsers
            .map(
                (user) => `
          <tr>
            <td>${escapeHtml(String(user.id))}</td>
            <td>${escapeHtml(user.name || "-")}</td>
            <td>${escapeHtml(user.email || "-")}</td>
            <td><span class="table-badge">${escapeHtml(user.role || "USER")}</span></td>
            <td>
              <div class="row-actions">
                <button class="secondary-button" type="button" data-action="edit" data-id="${user.id}">Edit</button>
                <button class="ghost-button" type="button" data-action="inspect" data-id="${user.id}">Inspect</button>
                <button class="danger-button" type="button" data-action="delete" data-id="${user.id}">Delete</button>
              </div>
            </td>
          </tr>
        `
            )
            .join("");

        elements.usersTableBody.querySelectorAll("button[data-action]").forEach((button) => {
            button.addEventListener("click", handleTableAction);
        });
    }

    function getPaginatedUsers() {
        const start = (state.currentPage - 1) * state.pageSize;
        return state.filteredUsers.slice(start, start + state.pageSize);
    }

    function updatePagination() {
        const totalPages = Math.max(1, Math.ceil(state.filteredUsers.length / state.pageSize));
        elements.paginationInfo.textContent = `Page ${state.currentPage} of ${totalPages}`;
        elements.prevPageBtn.disabled = state.currentPage <= 1;
        elements.nextPageBtn.disabled = state.currentPage >= totalPages;
    }

    function updateDashboard() {
        const totalUsers = state.users.length;
        const adminUsers = state.users.filter((user) => String(user.role).toUpperCase() === "ADMIN").length;
        const activeUsers = state.users.filter((user) => String(user.role).toUpperCase() === "ADMIN" || user.email).length;

        elements.totalUsersValue.textContent = String(totalUsers);
        elements.activeUsersValue.textContent = String(activeUsers);
        elements.adminUsersValue.textContent = String(adminUsers);
        elements.searchableUsersValue.textContent = `${state.filteredUsers.length} visible records`;
    }

    function updateLastRefresh() {
        elements.lastRefreshValue.textContent = new Date().toLocaleString();
    }

    function handleSearch() {
        state.currentPage = 1;
        applyFiltersAndSorting();
    }

    function handleSortFieldChange(event) {
        state.sortField = event.target.value;
        applyFiltersAndSorting();
    }

    function toggleSortDirection() {
        state.sortDirection = state.sortDirection === "asc" ? "desc" : "asc";
        elements.sortDirectionBtn.textContent = state.sortDirection === "asc" ? "Ascending" : "Descending";
        applyFiltersAndSorting();
    }

    function changePage(offset) {
        const totalPages = Math.max(1, Math.ceil(state.filteredUsers.length / state.pageSize));
        const nextPage = state.currentPage + offset;

        if (nextPage < 1 || nextPage > totalPages) {
            return;
        }

        state.currentPage = nextPage;
        renderUsersTable();
        updatePagination();
    }

    async function handleTableAction(event) {
        const { action, id } = event.currentTarget.dataset;

        if (action === "edit") {
            await populateFormForEdit(id);
            return;
        }

        if (action === "inspect") {
            await inspectUser(id);
            return;
        }

        if (action === "delete") {
            openDeleteModal(id);
        }
    }

    async function populateFormForEdit(id) {
        try {
            disableForm(true);
            const user = await window.userApi.getUserById(id);
            elements.userId.value = user.id;
            elements.nameInput.value = user.name || "";
            elements.emailInput.value = user.email || "";
            elements.passwordInput.value = user.password || "";
            elements.roleInput.value = user.role || "USER";
            elements.formTitle.textContent = `Edit User #${user.id}`;
            elements.submitBtn.textContent = "Update User";
            setFormMessage("Editing existing user record.", false);
            switchView("create");
            elements.nameInput.focus();
        } catch (error) {
            handleApiFailure(error, `Unable to load user ${id}.`);
        } finally {
            disableForm(false);
        }
    }

    async function inspectUser(id) {
        try {
            const user = await window.userApi.getUserById(id);
            writeApiError(JSON.stringify(user, null, 2));
            showToast(`Loaded details for ${user.name}.`, "success");
            switchView("home");
        } catch (error) {
            handleApiFailure(error, `Unable to inspect user ${id}.`);
        }
    }

    async function handleFormSubmit(event) {
        event.preventDefault();

        if (state.isSubmitting) {
            return;
        }

        const payload = {
            name: elements.nameInput.value.trim(),
            email: elements.emailInput.value.trim(),
            password: elements.passwordInput.value,
            role: elements.roleInput.value,
        };

        if (!payload.name || !payload.email || !payload.password || !payload.role) {
            setFormMessage("All fields are required.", true);
            showToast("Complete all form fields before submitting.", "error");
            return;
        }

        state.isSubmitting = true;
        disableForm(true);

        const isEditing = Boolean(elements.userId.value);
        const actionLabel = isEditing ? "updated" : "created";

        try {
            if (isEditing) {
                await window.userApi.updateUser(elements.userId.value, payload);
            } else {
                await window.userApi.createUser(payload);
            }

            setFormMessage(`User ${actionLabel} successfully.`, false);
            showToast(`User ${actionLabel} successfully.`, "success");
            resetForm();
            await loadUsers();
            switchView("users");
        } catch (error) {
            handleApiFailure(error, `User could not be ${isEditing ? "updated" : "created"}.`);
            setFormMessage(error.message || "Request failed.", true);
        } finally {
            state.isSubmitting = false;
            disableForm(false);
        }
    }

    function resetForm() {
        elements.userForm.reset();
        elements.userId.value = "";
        elements.formTitle.textContent = "Create User";
        elements.submitBtn.textContent = "Create User";
        setFormMessage("", false);
    }

    function setFormMessage(message, isError) {
        elements.formMessage.textContent = message;
        elements.formMessage.classList.toggle("is-error", Boolean(message) && isError);
        elements.formMessage.classList.toggle("is-success", Boolean(message) && !isError);
    }

    function openDeleteModal(id) {
        state.pendingDeleteId = id;
        const user = state.users.find((entry) => String(entry.id) === String(id));
        elements.confirmText.textContent = user
            ? `Delete ${user.name} (${user.email})? This action cannot be undone.`
            : "This action cannot be undone.";
        elements.confirmModal.hidden = false;
    }

    function closeDeleteModal() {
        state.pendingDeleteId = null;
        elements.confirmModal.hidden = true;
    }

    async function confirmDelete() {
        if (!state.pendingDeleteId) {
            return;
        }

        elements.confirmDeleteBtn.disabled = true;

        try {
            await window.userApi.deleteUser(state.pendingDeleteId);
            showToast("User deleted successfully.", "success");
            closeDeleteModal();
            await loadUsers();
        } catch (error) {
            handleApiFailure(error, "Delete request failed.");
            showToast(error.message || "Delete request failed.", "error");
        } finally {
            elements.confirmDeleteBtn.disabled = false;
        }
    }

    function setTableLoading(isLoading) {
        elements.tableLoader.hidden = !isLoading;
    }

    function disableActionButtons(isDisabled) {
        elements.dashboardRefreshBtn.disabled = isDisabled;
        elements.refreshUsersBtn.disabled = isDisabled;
    }

    function disableForm(isDisabled) {
        elements.submitBtn.disabled = isDisabled;
        elements.resetBtn.disabled = isDisabled;
        elements.nameInput.disabled = isDisabled;
        elements.emailInput.disabled = isDisabled;
        elements.passwordInput.disabled = isDisabled;
        elements.roleInput.disabled = isDisabled;
    }

    function handleApiFailure(error, fallbackMessage) {
        const message = error && error.message ? error.message : fallbackMessage;
        writeApiError(JSON.stringify({
            message,
            status: error && typeof error.status !== "undefined" ? error.status : "unknown",
            payload: error && typeof error.payload !== "undefined" ? error.payload : null,
        }, null, 2));
        showToast(message, "error");
    }

    function writeApiError(content) {
        elements.apiErrorOutput.textContent = content;
    }

    function showToast(message, type) {
        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        toast.textContent = message;
        elements.toastContainer.appendChild(toast);

        window.setTimeout(() => {
            toast.remove();
        }, 3200);
    }

    function restoreTheme() {
        const savedTheme = localStorage.getItem("ump-theme");
        if (savedTheme === "dark") {
            document.body.classList.add("dark-mode");
        }
    }

    function toggleTheme() {
        document.body.classList.toggle("dark-mode");
        localStorage.setItem("ump-theme", document.body.classList.contains("dark-mode") ? "dark" : "light");
    }

    function escapeHtml(value) {
        return String(value)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
    }
})();
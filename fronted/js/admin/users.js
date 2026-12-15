const usersTableBody = document.getElementById("users-table-body");
const usersCount = document.getElementById("users-count");
const paginationButtons = document.getElementById("pagination-buttons");

const searchInput = document.getElementById("search-users");
const roleFilter = document.getElementById("filter-role");
const statusFilter = document.getElementById("filter-status");
const resetFiltersButton = document.getElementById("reset-filters");

let currentPage = 1;
const usersPerPage = 10;

let allUsers = [];
let totalPages = 1;

// CSRF ZAŠTITA
async function getCsrfToken() {
    const response = await fetch(`${API_URL}/csrf-token`, {
        method: "GET",
        credentials: "include"
    });

    const data = await response.json();

    if (!response.ok || !data.csrf_token) {
        throw new Error("Sigurnosna provjera nije uspjela.");
    }

    return data.csrf_token;
}

// DOHVAĆANJE KORISNIKA
async function loadUsers(page = 1) {
    try {
        const search = searchInput.value.trim();

        const params = new URLSearchParams({
            page: page,
            per_page: usersPerPage,
            search: search
        });

        if (roleFilter.value !== "") {
            params.append("uloga_id", roleFilter.value);
        }

        if (statusFilter.value !== "") {
            params.append("aktivan", statusFilter.value);
        }

        const response = await fetch(
            `${API_URL}/admin/users?${params}`,
            {
                method: "GET",
                credentials: "include"
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Greška pri dohvaćanju korisnika."
            );
        }

        allUsers = data.users;
        currentPage = data.pagination.page;
        totalPages = Math.max(1, data.pagination.total_pages);

        renderUsers(allUsers);
        renderPagination();
        updateUsersCount();

    } catch (error) {
        console.error("Greška:", error);

        usersTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-message">
                    Nije moguće učitati korisnike.
                </td>
            </tr>
        `;

        usersCount.textContent = "";
        paginationButtons.innerHTML = "";

        showAdminToast(error.message, "danger");
    }
}



// PRIKAZ KORISNIKA
function renderUsers(users) {
    if (!users || users.length === 0) {
        usersTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-message">
                    Nije pronađen nijedan korisnik.
                </td>
            </tr>
        `;
        return;
    }

    usersTableBody.innerHTML = users.map(user => {
        const fullName = [user.ime, user.prezime]
            .filter(Boolean)
            .join(" ");

        const displayName = fullName || user.korisnicko_ime;

        const roleNames = {
            1: "Korisnik",
            2: "Urednik",
            3: "Administrator"
        };

        const statusBadge = user.aktivan
            ? `<span class="status-badge status-published">Aktivan</span>`
            : `<span class="status-badge status-withdrawn">Deaktiviran</span>`;

        const registeredDate = user.kreirano
            ? new Date(user.kreirano).toLocaleDateString("hr-HR")
            : "–";

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(displayName)}</strong>
                    <div class="text-muted small">@${escapeHTML(user.korisnicko_ime)}</div>
                </td>
                <td>${escapeHTML(user.email)}</td>
                <td>${escapeHTML(user.drzava || "–")}</td>
                <td>${roleNames[user.uloga_id] || "Nepoznata uloga"}</td>
                <td>${statusBadge}</td>
                <td>${registeredDate}</td>
                <td>
                    <button
                        type="button"
                        class="action-btn action-btn-role"
                        title="Promijeni ulogu"
                        data-role-user-id="${Number(user.id)}">
                        <i class="bi bi-person-gear"></i>
                    </button>

                    <button
                        type="button"
                        class="action-btn ${user.aktivan ? "action-btn-deactivate" : "action-btn-activate"}"
                        title="${user.aktivan ? "Deaktiviraj račun" : "Aktiviraj račun"}"
                        data-status-user-id="${Number(user.id)}">
                        <i class="bi ${user.aktivan ? "bi-person-x" : "bi-person-check"}"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}



// HTML ESCAPING
usersTableBody.addEventListener("click", event => {
    const roleButton = event.target.closest("[data-role-user-id]");
    const statusButton = event.target.closest("[data-status-user-id]");
    if (roleButton) openRoleModal(Number(roleButton.dataset.roleUserId));
    if (statusButton) openStatusModal(Number(statusButton.dataset.statusUserId));
});

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

// BROJ KORISNIKA
function updateUsersCount() {
    usersCount.textContent = `Stranica ${currentPage} od ${totalPages}`;
}

// PAGINACIJA
function renderPagination() {
    paginationButtons.innerHTML = "";

    const previousButton = document.createElement("button");
    previousButton.type = "button";
    previousButton.className = "btn btn-sm btn-outline-secondary me-1";
    previousButton.innerHTML = '<i class="bi bi-chevron-left"></i>';
    previousButton.disabled = currentPage === 1;

    previousButton.addEventListener("click", () => {
        loadUsers(currentPage - 1);
    });

    paginationButtons.appendChild(previousButton);

    for (let page = 1; page <= totalPages; page++) {
        const pageButton = document.createElement("button");

        pageButton.type = "button";
        pageButton.className = page === currentPage
            ? "btn btn-sm btn-burgundy me-1"
            : "btn btn-sm btn-outline-secondary me-1";

        pageButton.textContent = page;

        pageButton.addEventListener("click", () => {
            loadUsers(page);
        });

        paginationButtons.appendChild(pageButton);
    }

    const nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.className = "btn btn-sm btn-outline-secondary";
    nextButton.innerHTML = '<i class="bi bi-chevron-right"></i>';
    nextButton.disabled = currentPage === totalPages;

    nextButton.addEventListener("click", () => {
        loadUsers(currentPage + 1);
    });

    paginationButtons.appendChild(nextButton);
}

// PRETRAŽIVANJE I FILTRIRANJE
let searchTimeout;

searchInput.addEventListener("input", () => {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(() => {
        currentPage = 1;
        loadUsers(1);
    }, 400);
});

roleFilter.addEventListener("change", () => {
    currentPage = 1;
    loadUsers(1);
});

statusFilter.addEventListener("change", () => {
    currentPage = 1;
    loadUsers(1);
});

resetFiltersButton.addEventListener("click", () => {
    searchInput.value = "";
    roleFilter.value = "";
    statusFilter.value = "";

    currentPage = 1;
    loadUsers(1);
});

// PROMJENA KORISNIČKE ULOGE
const changeRoleModal = new bootstrap.Modal(
    document.getElementById("changeRoleModal")
);

const roleUserName = document.getElementById("role-user-name");
const newUserRole = document.getElementById("new-user-role");
const roleError = document.getElementById("role-error");

const confirmChangeRoleButton = document.getElementById("confirm-change-role");

let selectedUserId = null;

function openRoleModal(userId) {
    const user = allUsers.find(user => user.id === userId);

    if (!user) {
        return;
    }

    selectedUserId = user.id;

    const fullName = [user.ime, user.prezime]
        .filter(Boolean)
        .join(" ");

    roleUserName.textContent = fullName || user.korisnicko_ime;
    newUserRole.value = user.uloga_id;
    roleError.textContent = "";

    changeRoleModal.show();
}


confirmChangeRoleButton.addEventListener("click", async () => {
    if (!selectedUserId) {
        return;
    }

    const newRoleId = Number(newUserRole.value);

    roleError.textContent = "";
    confirmChangeRoleButton.disabled = true;

    try {
        const csrfToken = await getCsrfToken();

        const response = await fetch(
            `${API_URL}/admin/users/${selectedUserId}/role`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": csrfToken
                },
                credentials: "include",
                body: JSON.stringify({
                    uloga_id: newRoleId
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Promjena uloge nije uspjela."
            );
        }

        changeRoleModal.hide();

        showAdminToast(
            "Korisnička uloga uspješno je promijenjena."
        );

        await loadUsers(currentPage);

    } catch (error) {
        roleError.textContent = error.message;

    } finally {
        confirmChangeRoleButton.disabled = false;
    }
});

// AKTIVACIJA I DEAKTIVACIJA RAČUNA
const changeStatusModal = new bootstrap.Modal(
    document.getElementById("changeStatusModal")
);

const statusConfirmationMessage = document.getElementById("status-confirmation-message");
const statusUserName = document.getElementById("status-user-name");
const statusError = document.getElementById("status-error");

const confirmChangeStatusButton = document.getElementById("confirm-change-status");

let selectedUserStatus = null;

function openStatusModal(userId) {
    const user = allUsers.find(user => user.id === userId);

    if (!user) {
        return;
    }

    selectedUserId = user.id;
    selectedUserStatus = !Boolean(user.aktivan);

    const fullName = [user.ime, user.prezime]
        .filter(Boolean)
        .join(" ");

    statusUserName.textContent = fullName || user.korisnicko_ime;

    statusConfirmationMessage.textContent = selectedUserStatus
        ? "Želite li aktivirati račun ovog korisnika?"
        : "Želite li deaktivirati račun ovog korisnika?";

    confirmChangeStatusButton.textContent = selectedUserStatus
        ? "Aktiviraj račun"
        : "Deaktiviraj račun";

    statusError.textContent = "";

    changeStatusModal.show();
}
confirmChangeStatusButton.addEventListener("click", async () => {
    if (!selectedUserId || selectedUserStatus === null) {
        return;
    }

    statusError.textContent = "";
    confirmChangeStatusButton.disabled = true;

    try {
        const csrfToken = await getCsrfToken();

        const response = await fetch(
            `${API_URL}/admin/users/${selectedUserId}/status`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": csrfToken
                },
                credentials: "include",
                body: JSON.stringify({
                    aktivan: selectedUserStatus
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Promjena statusa nije uspjela."
            );
        }

        changeStatusModal.hide();

        showAdminToast(
            selectedUserStatus
                ? "Korisnički račun uspješno je aktiviran."
                : "Korisnički račun uspješno je deaktiviran."
        );

        await loadUsers(currentPage);

    } catch (error) {
        statusError.textContent = error.message;

    } finally {
        confirmChangeStatusButton.disabled = false;
    }
});

function showAdminToast(message, type = "success") {
    const toastElement = document.getElementById("admin-toast");
    const toastMessage = document.getElementById("admin-toast-message");
    toastMessage.textContent = message;
    toastElement.classList.remove("text-bg-success", "text-bg-danger");
    toastElement.classList.add(
        type === "success" ? "text-bg-success" : "text-bg-danger"
    );
    const toast = bootstrap.Toast.getOrCreateInstance(toastElement, {
        delay: 3000
    });
    toast.show();
}

// INICIJALIZACIJA
loadUsers(1);
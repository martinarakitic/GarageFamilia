
(() => {
    window.API_URL = window.location.origin;

    const tableBody = document.getElementById("categories-table-body");
    const categoryCount = document.getElementById("category-count");
    const searchInput = document.getElementById("search-categories");
    const paginationButtons = document.getElementById("pagination-buttons");

    const addButton = document.getElementById("add-category-button");
    const categoryForm = document.getElementById("category-form");

    const categoryModalElement = document.getElementById("categoryModal");
    const categoryModal = new bootstrap.Modal(categoryModalElement);

    const modalTitle = document.getElementById("category-modal-title");
    const categoryId = document.getElementById("category-id");
    const categoryName = document.getElementById("category-name");
    const categoryMessage = document.getElementById("category-message");
    const saveButton = document.getElementById("save-category-button");
    let currentPage = 1;
    const perPage = 20;
    let searchTimeout = null;

    // Siguran prikaz teksta
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    // Dohvaćanje CSRF tokena
    async function getCsrfToken() {
        const response = await fetch(`${API_URL}/csrf-token`, {
            method: "GET",
            credentials: "include"
        });

        if (!response.ok) {
            throw new Error("Sigurnosna provjera nije uspjela.");
        }

        const data = await response.json();

        if (!data.csrf_token) {
            throw new Error("Sigurnosni token nije dostupan.");
        }

        return data.csrf_token;
    }

    // Dohvaćanje kategorija
    async function loadCategories() {
        try {
            const params = new URLSearchParams({ page: currentPage, per_page: perPage });
            const searchTerm = searchInput.value.trim().slice(0, 100);
            if (searchTerm) params.set("q", searchTerm);
            const response = await fetch(`${API_URL}/admin/categories?${params.toString()}`, {
                method: "GET",
                credentials: "include"
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Dohvaćanje kategorija nije uspjelo.");
            }

            renderCategories(data.categories);

            renderPagination(data);

        } catch (error) {
            console.error(error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="2" class="empty-message">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            categoryCount.textContent = "Greška pri učitavanju.";
        }
    }

    function renderPagination(data) {
        const totalPages = Math.max(1, data.total_pages);
        categoryCount.textContent = `Stranica ${data.page} od ${totalPages}`;

        let buttons = `<button class="btn btn-sm btn-outline-secondary me-1" data-page="${data.page - 1}" ${data.page === 1 ? "disabled" : ""} aria-label="Prethodna stranica"><i class="bi bi-chevron-left"></i></button>`;
        for (let page = 1; page <= totalPages; page++) {
            buttons += `<button class="btn btn-sm ${page === data.page ? "btn-burgundy" : "btn-outline-secondary"} me-1" data-page="${page}">${page}</button>`;
        }
        buttons += `<button class="btn btn-sm btn-outline-secondary" data-page="${data.page + 1}" ${data.page === totalPages ? "disabled" : ""} aria-label="Sljedeća stranica"><i class="bi bi-chevron-right"></i></button>`;
        paginationButtons.innerHTML = buttons;
    }

    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            currentPage = 1;
            loadCategories();
        }, 400);
    });

    paginationButtons.addEventListener("click", event => {
        const button = event.target.closest("button[data-page]");
        if (!button || button.disabled) return;
        const page = Number(button.dataset.page);
        if (!Number.isInteger(page) || page < 1) return;
        currentPage = page;
        loadCategories();
    });

    // Prikaz kategorija
    function renderCategories(categories) {
        if (!categories || categories.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="2" class="empty-message">
                        Trenutačno nema kategorija.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = categories.map(category => `
            <tr>
                <td class="category-name">
                    ${escapeHTML(category.naziv)}
                </td>

                <td class="text-end">
                    <button
                        type="button"
                        class="action-btn"
                        data-action="edit"
                        data-id="${Number(category.id)}"
                        title="Uredi kategoriju"
                    >
                        <i class="bi bi-pencil"></i>
                    </button>

                    <button
                        type="button"
                        class="action-btn"
                        data-action="delete"
                        data-id="${Number(category.id)}"
                        title="Obriši kategoriju"
                    >
                        <i class="bi bi-trash"></i>
                    </button>
                </td>
            </tr>
        `).join("");
    }

    // Dodavanje nove kategorije
    addButton.addEventListener("click", () => {
        categoryForm.reset();
        categoryId.value = "";
        categoryMessage.textContent = "";

        modalTitle.textContent = "Nova kategorija";
        saveButton.textContent = "Spremi kategoriju";

        categoryModal.show();
    });

    // Uređivanje i brisanje kategorija
    tableBody.addEventListener("click", async event => {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;

        if (!Number.isInteger(id) || id < 1) return;

        if (action === "edit") {
            const row = button.closest("tr");
            const name = row.querySelector(".category-name").textContent.trim();

            categoryForm.reset();
            categoryId.value = id;
            categoryName.value = name;
            categoryMessage.textContent = "";

            modalTitle.textContent = "Uredi kategoriju";
            saveButton.textContent = "Spremi promjene";

            categoryModal.show();
        }

        if (action === "delete") {
            await deleteCategory(id);
        }
    });

    // Spremanje kategorije
    categoryForm.addEventListener("submit", async event => {
        event.preventDefault();

        const id = categoryId.value;
        const name = categoryName.value.trim();

        if (!name) {
            showMessage("Unesi naziv kategorije.", "danger");
            return;
        }

        const isEditing = Boolean(id);

        if (isEditing && (!Number.isInteger(Number(id)) || Number(id) < 1)) {
            showMessage("Neispravan ID kategorije.", "danger");
            return;
        }

        const url = isEditing
            ? `${API_URL}/admin/categories/${Number(id)}`
            : `${API_URL}/admin/categories`;

        const method = isEditing ? "PUT" : "POST";

        saveButton.disabled = true;
        saveButton.textContent = "Spremanje...";

        try {
            const csrfToken = await getCsrfToken();

            const response = await fetch(url, {
                method,
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": csrfToken
                },
                body: JSON.stringify({ name })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Spremanje kategorije nije uspjelo.");
            }

            categoryModal.hide();
            await loadCategories();

        } catch (error) {
            console.error(error);
            showMessage(error.message, "danger");

        } finally {
            saveButton.disabled = false;
            saveButton.textContent = isEditing
                ? "Spremi promjene"
                : "Spremi kategoriju";
        }
    });

    // Brisanje kategorije
    async function deleteCategory(id) {
        const confirmed = confirm(
            "Želiš li zaista obrisati ovu kategoriju?"
        );

        if (!confirmed) return;

        try {
            const csrfToken = await getCsrfToken();

            const response = await fetch(`${API_URL}/admin/categories/${id}`, {
                method: "DELETE",
                credentials: "include",
                headers: {
                    "X-CSRF-Token": csrfToken
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Brisanje kategorije nije uspjelo.");
            }
            await loadCategories();
        } catch (error) {
            console.error(error);
            alert(error.message);
        }
    }
    // Poruke u modalu
    function showMessage(message, type = "success") {
        categoryMessage.className = `mt-3 small text-${type}`;
        categoryMessage.textContent = message;
    }
    // Početno učitavanje
    loadCategories();
})();

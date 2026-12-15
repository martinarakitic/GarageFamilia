window.API_URL = window.location.origin;

document.addEventListener("DOMContentLoaded", () => {
    const tableBody = document.getElementById("news-table-body");
    const searchInput = document.getElementById("search-news");
    const statusFilter = document.getElementById("filter-status");
    const categoryFilter = document.getElementById("filter-category");
    const resetButton = document.getElementById("reset-filters");
    const newsCount = document.getElementById("news-count");
    const paginationButtons = document.getElementById("pagination-buttons");
    const deleteModalElement = document.getElementById("deleteNewsModal");
    const deleteModal = new bootstrap.Modal(deleteModalElement);
    const deleteNewsTitle = document.getElementById("delete-news-title");
    const deleteNewsError = document.getElementById("delete-news-error");
    const confirmDeleteButton = document.getElementById("confirm-delete-news");

    let selectedNewsId = null;
    let currentPage = 1;
    const perPage = 20;
    let searchTimeout = null;

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function getStatus(status) {
        const statuses = {
            nacrt: {
                label: "Nacrt",
                className: "status-draft"
            },
            objavljeno: {
                label: "Objavljeno",
                className: "status-published"
            },
            povuceno: {
                label: "Povučeno",
                className: "status-withdrawn"
            }
        };

        return statuses[status] || {
            label: "Nepoznat status",
            className: "status-draft"
        };
    }

    function formatDateTime(date) {
        if (!date) return "—";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "—";
        }

        return parsedDate.toLocaleString("hr-HR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    async function getCsrfToken() {
        const response = await fetch(`${API_URL}/csrf-token`, {
            credentials: "include"
        });

        if (!response.ok) {
            throw new Error("Nije moguće dohvatiti sigurnosni token.");
        }

        const data = await response.json();

        if (!data.csrf_token) {
            throw new Error("Sigurnosni token nije dostupan.");
        }

        return data.csrf_token;
    }

    async function loadCategories() {
        try {
            const response = await fetch(`${API_URL}/admin/categories`, {
                credentials: "include"
            });

            if (!response.ok) {
                throw new Error("Dohvat kategorija nije uspio.");
            }

            const data = await response.json();

            categoryFilter.replaceChildren();

            const defaultOption = document.createElement("option");
            defaultOption.value = "";
            defaultOption.textContent = "Sve kategorije";
            categoryFilter.appendChild(defaultOption);

            data.categories.forEach(category => {
                const option = document.createElement("option");
                option.value = category.id;
                option.textContent = category.naziv;
                categoryFilter.appendChild(option);
            });
        } catch (error) {
            console.error("Greška pri dohvaćanju kategorija:", error);
        }
    }

    async function loadNews() {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-message">
                    <div class="spinner-border spinner-border-sm me-2"></div>
                    Učitavanje novosti...
                </td>
            </tr>
        `;

        try {
            const params = new URLSearchParams({
                page: currentPage,
                per_page: perPage
            });

            const searchTerm = searchInput.value.trim().slice(0, 100);
            const selectedStatus = statusFilter.value;
            const selectedCategory = categoryFilter.value;

            if (searchTerm) {
                params.append("q", searchTerm);
            }

            if (selectedStatus) {
                params.append("status_filter", selectedStatus);
            }

            if (selectedCategory) {
                params.append("category_id", selectedCategory);
            }

            const response = await fetch(
                `${API_URL}/admin/news?${params.toString()}`,
                {
                    credentials: "include"
                }
            );

            if (response.status === 401 || response.status === 403) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="7" class="empty-message">
                            Nemate ovlasti za pregled ovih novosti.
                        </td>
                    </tr>
                `;
                newsCount.textContent = "";
                paginationButtons.innerHTML = "";
                return;
            }

            if (!response.ok) {
                throw new Error("Dohvat novosti nije uspio.");
            }

            const data = await response.json();

            renderNews(data.news);
            renderPagination(data);

        } catch (error) {
            console.error("Greška pri dohvaćanju novosti:", error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        Došlo je do pogreške pri učitavanju novosti.
                        Pokušajte ponovno.
                    </td>
                </tr>
            `;

            newsCount.textContent = "";
            paginationButtons.innerHTML = "";
        }
    }

    function renderNews(news) {
        if (!news || news.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        <i class="bi bi-newspaper fs-3 d-block mb-2"></i>
                        Nema pronađenih novosti.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = news.map(item => {
            const status = getStatus(item.status);

            return `
                <tr>
                    <td>
                        <div class="news-title">
                            ${escapeHTML(item.naslov)}
                        </div>
                        <small class="text-secondary">
                            ID: ${escapeHTML(item.id)}
                        </small>
                    </td>
                    <td>${escapeHTML(item.kategorija)}</td>
                    <td>${escapeHTML(item.autor)}</td>
                    <td>
                        <span class="status-badge ${status.className}">
                            ${status.label}
                        </span>
                    </td>
                    <td>${formatDateTime(item.kreirano)}</td>
                    <td>${formatDateTime(item.azurirano)}</td>
                    <td class="text-end">
                        <a
                            href="news_editor.html?id=${encodeURIComponent(item.id)}"
                            class="action-btn d-inline-flex align-items-center justify-content-center"
                            title="Uredi novost"
                        >
                            <i class="bi bi-pencil"></i>
                        </a>
                        <button
                            type="button"
                            class="action-btn delete-news"
                            data-id="${escapeHTML(item.id)}"
                            title="Obriši novost"
                        >
                            <i class="bi bi-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function renderPagination(data) {
        const totalPages = Math.max(1, data.total_pages || 1);

        newsCount.textContent = `Stranica ${data.page} od ${totalPages}`;

        let buttons = `
            <button
                class="btn btn-sm btn-outline-secondary me-1"
                data-page="${data.page - 1}"
                ${data.page === 1 ? "disabled" : ""}
            >
                <i class="bi bi-chevron-left"></i>
            </button>
        `;

        for (let page = 1; page <= totalPages; page++) {
            buttons += `
                <button
                    class="btn btn-sm ${page === data.page ? "btn-burgundy" : "btn-outline-secondary"} me-1"
                    data-page="${page}"
                >
                    ${page}
                </button>
            `;
        }

        buttons += `
            <button
                class="btn btn-sm btn-outline-secondary"
                data-page="${data.page + 1}"
                ${data.page === totalPages ? "disabled" : ""}
            >
                <i class="bi bi-chevron-right"></i>
            </button>
        `;

        paginationButtons.innerHTML = buttons;
    }

    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimeout);

        searchTimeout = setTimeout(() => {
            currentPage = 1;
            loadNews();
        }, 400);
    });

    statusFilter.addEventListener("change", () => {
        currentPage = 1;
        loadNews();
    });

    categoryFilter.addEventListener("change", () => {
        currentPage = 1;
        loadNews();
    });

    resetButton.addEventListener("click", () => {
        clearTimeout(searchTimeout);
        searchInput.value = "";
        statusFilter.value = "";
        categoryFilter.value = "";
        currentPage = 1;
        loadNews();
    });

    paginationButtons.addEventListener("click", event => {
        const button = event.target.closest("button[data-page]");

        if (!button || button.disabled) return;

        const page = Number(button.dataset.page);

        if (!Number.isInteger(page) || page < 1) return;

        currentPage = page;
        loadNews();
    });

    tableBody.addEventListener("click", event => {
        const deleteButton = event.target.closest(".delete-news");

        if (!deleteButton) return;

        const newsId = deleteButton.dataset.id;

        if (!/^[1-9]\d*$/.test(newsId || "")) return;

        selectedNewsId = newsId;

        const newsRow = deleteButton.closest("tr");
        const newsTitle = newsRow.querySelector(".news-title").textContent.trim();

        deleteNewsTitle.textContent = newsTitle;
        deleteNewsError.textContent = "";
        deleteNewsError.classList.add("d-none");

        confirmDeleteButton.disabled = false;
        confirmDeleteButton.innerHTML = `
            <i class="bi bi-trash me-2"></i>Obriši novost
        `;

        deleteModal.show();
    });

    confirmDeleteButton.addEventListener("click", async () => {
        if (!selectedNewsId || !/^[1-9]\d*$/.test(selectedNewsId)) {
            return;
        }

        confirmDeleteButton.disabled = true;
        confirmDeleteButton.innerHTML = `
            <span class="spinner-border spinner-border-sm me-2"></span>
            Brisanje...
        `;

        deleteNewsError.classList.add("d-none");

        try {
            const csrfToken = await getCsrfToken();

            const response = await fetch(
                `${API_URL}/admin/news/${selectedNewsId}`,
                {
                    method: "DELETE",
                    headers: {
                        "X-CSRF-Token": csrfToken
                    },
                    credentials: "include"
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Brisanje novosti nije uspjelo.");
            }

            selectedNewsId = null;
            deleteModal.hide();

            await loadNews();

        } catch (error) {
            console.error("Greška pri brisanju novosti:", error);

            deleteNewsError.textContent =
                error.message || "Nije moguće povezati se s poslužiteljem.";

            deleteNewsError.classList.remove("d-none");

            confirmDeleteButton.disabled = false;
            confirmDeleteButton.innerHTML = `
                <i class="bi bi-trash me-2"></i>Obriši novost
            `;
        }
    });

    deleteModalElement.addEventListener("hidden.bs.modal", () => {
        selectedNewsId = null;
        deleteNewsTitle.textContent = "";
        deleteNewsError.textContent = "";
        deleteNewsError.classList.add("d-none");

        confirmDeleteButton.disabled = false;
        confirmDeleteButton.innerHTML = `
            <i class="bi bi-trash me-2"></i>Obriši novost
        `;
    });

    loadCategories();
    loadNews();
});

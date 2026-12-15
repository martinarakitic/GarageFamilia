const API_BASE = window.location.origin;

const loadingElement = document.getElementById("article-loading");
const errorElement = document.getElementById("article-error");
const articleContainer = document.getElementById("article-container");

const categoryElement = document.getElementById("article-category");
const dateElement = document.getElementById("article-date");
const titleElement = document.getElementById("article-title");
const authorElement = document.getElementById("article-author");

const imageWrapper = document.getElementById("article-image-wrapper");
const imageElement = document.getElementById("article-image");
const contentElement = document.getElementById("article-body");

function getImageURL(path) {
    if (!path || typeof path !== "string") return "";

    const normalized = path.replace(/\\/g, "/").trim();
    let imageURL;
    if (/^https?:\/\//i.test(normalized)) {
        imageURL = normalized;
    } else if (normalized.startsWith("/uploads/")) {
        imageURL = `${API_BASE}${normalized}`;
    } else if (normalized.startsWith("uploads/")) {
        imageURL = `${API_BASE}/${normalized}`;
    } else {
        imageURL = `${API_BASE}/uploads/${normalized.replace(/^\/+/, "")}`;
    }

    try {
        const parsedURL = new URL(imageURL);
        if (!["http:", "https:"].includes(parsedURL.protocol)) {
            return "";
        }
        if (parsedURL.origin !== new URL(API_BASE).origin &&
            !/^https?:\/\//i.test(normalized)) {
            return "";
        }
        return parsedURL.href;
    } catch {
        return "";
    }
}

function formatDate(date) {
    if (!date) return "";
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
        return "";
    }
    return parsedDate.toLocaleDateString("hr-HR", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });
}

function renderArticle(news) {
    if (!news || typeof news !== "object") {
        throw new Error("Podaci o novosti nisu ispravni.");
    }

    document.title = `${news.naslov || "Novost"} | GRGxFAM`;

    categoryElement.textContent = news.kategorija || "";
    dateElement.textContent = formatDate(news.objavljeno_u);
    dateElement.dateTime = news.objavljeno_u || "";

    titleElement.textContent = news.naslov || "";
    authorElement.textContent = news.autor || "";

    const imageURL = getImageURL(news.slika_putanja);
    imageElement.onerror = () => {
        imageWrapper.classList.add("d-none");
        imageElement.removeAttribute("src");
    };
    if (imageURL) {
        imageElement.src = imageURL;
        imageElement.alt = news.slika_alt || news.naslov || "";
        imageWrapper.classList.remove("d-none");
    } else {
        imageElement.removeAttribute("src");
        imageElement.alt = "";
        imageWrapper.classList.add("d-none");
    }
    contentElement.innerHTML = window.sanitizeRichContent(news.sadrzaj || "");
    contentElement.querySelectorAll("p").forEach((paragraph) => {
        if (!paragraph.textContent.replace(/[\u00a0\u200b\s]/g, "")) {
            paragraph.remove();
        }
    });
    articleContainer.classList.remove("d-none");
}

async function loadArticle() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("slug");
    if (!slug || slug.length > 220) {
        loadingElement.classList.add("d-none");
        errorElement.textContent = "Nije odabrana ispravna novost.";
        errorElement.classList.remove("d-none");
        return;
    }
    try {
        const response = await fetch(
            `${API_BASE}/news/${encodeURIComponent(slug)}`
        );
        if (response.status === 404) {
            throw new Error("Novost nije pronađena ili više nije dostupna.");
        }
        if (!response.ok) {
            throw new Error("Dohvaćanje novosti nije uspjelo.");
        }
        const data = await response.json();
        if (!data.news) {
            throw new Error("Podaci o novosti nisu dostupni.");
        }
        renderArticle(data.news);
    } catch (error) {
        articleContainer.classList.add("d-none");
        errorElement.textContent =
            error.message || "Došlo je do pogreške pri učitavanju novosti.";
        errorElement.classList.remove("d-none");
        console.error("Greška pri učitavanju novosti:", error);
    } finally {
        loadingElement.classList.add("d-none");
    }
}
loadArticle();


tinymce.init({
    selector: "#news-content",
    license_key: "gpl",
    language: "en",
    height: 500,
    resize: true,
    menubar: false,
    branding: false,
    promotion: false,
    plugins: [
        "lists",
        "link",
        "image",
        "table",
        "code",
        "autolink",
        "wordcount"
    ],
    toolbar: [
        "undo redo | blocks | bold italic underline strikethrough | alignleft aligncenter alignright alignjustify | bullist numlist | outdent indent",
        "| link image table | removeformat | code"
    ],
    block_formats: "Odlomak=p; Naslov 2=h2; Naslov 3=h3; Naslov 4=h4",
    toolbar_mode: "wrap",
    link_default_target: "_blank",
    link_assume_external_targets: true,
    image_caption: true,
    image_title: true,
    table_default_attributes: {
        border: "1"
    },
    table_default_styles: {
        width: "100%"
    },
    paste_as_text: false,
    content_style: `
        body {
            font-family: Montserrat, sans-serif;
            font-size: 14px;
            line-height: 1.8;
            color: #292A2C;
            padding: 15px;
        }
        h2 {
            font-size: 24px;
            font-weight: 700;
            color: #22060B;
            margin-top: 25px;
            margin-bottom: 12px;
        }
        h3 {
            font-size: 19px;
            font-weight: 700;
            color: #22060B;
            margin-top: 20px;
            margin-bottom: 10px;
        }
        h4 {
            font-size: 16px;
            font-weight: 600;
            color: #22060B;
        }
        p {
            margin-bottom: 15px;
        }
        a {
            color: #46101A;
        }
        blockquote {
            border-left: 3px solid #22060B;
            padding-left: 15px;
            color: #8D8D8A;
        }
        img {
            max-width: 100%;
            height: auto;
        }
    `
});

(() => {
    window.API_URL = window.location.origin;

    document.addEventListener("DOMContentLoaded", async () => {
        const form = document.getElementById("news-form");
        const titleInput = document.getElementById("news-title");
        const categorySelect = document.getElementById("news-category");
        const summaryInput = document.getElementById("news-summary");
        const imageInput = document.getElementById("news-image");
        const imagePreview = document.getElementById("image-preview");
        const removeImageButton = document.getElementById("remove-image");
        const statusSelect = document.getElementById("news-status");
        const heading = document.getElementById("editor-heading");
        const saveButton = document.getElementById("save-news");
        const message = document.getElementById("form-message");

        if (!form) return;

        let editorReady = false;
        let canChangeStatus = false;
        saveButton.disabled = true;
        statusSelect.disabled = true;

        const params = new URLSearchParams(window.location.search);
        const newsId = params.get("id");

        if (newsId && (!/^\d+$/.test(newsId) || Number(newsId) < 1)) {
            showMessage("Neispravan ID novosti.");
            return;
        }

        let previewUrl = null;
        let existingImagePath = null;

        function showMessage(text, type = "danger") {
            message.className = `alert alert-${type} mt-3`;
            message.textContent = text;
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
            const response = await fetch(`${API_URL}/admin/categories`, {
                credentials: "include"
            });

            if (!response.ok) {
                throw new Error("Nije moguće učitati kategorije.");
            }

            const data = await response.json();

            data.categories.forEach(category => {
                const option = document.createElement("option");
                option.value = category.id;
                option.textContent = category.naziv;
                categorySelect.appendChild(option);
            });
        }

        async function loadNews() {
            const response = await fetch(`${API_URL}/admin/news/${newsId}`, {
                credentials: "include"
            });

            if (!response.ok) {
                throw new Error("Nije moguće učitati novost.");
            }

            const data = await response.json();
            const news = data.news;

            heading.textContent = "Uredi novost";
            saveButton.textContent = "Spremi promjene";

            titleInput.value = news.title;
            categorySelect.value = news.category_id;
            summaryInput.value = news.summary;
            tinymce.get("news-content").setContent(news.content || "");
            statusSelect.value = news.status;

            if (news.image_path) {
                existingImagePath = news.image_path;
                imagePreview.src = `${API_URL}/uploads/${encodeURIComponent(news.image_path)}`;
                imagePreview.style.display = "block";
            }
        }

        function clearPreviewUrl() {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
                previewUrl = null;
            }
        }

        imageInput.addEventListener("change", () => {
            const file = imageInput.files[0];

            if (!file) return;

            clearPreviewUrl();
            previewUrl = URL.createObjectURL(file);
            imagePreview.src = previewUrl;
            imagePreview.style.display = "block";
        });

        if (removeImageButton) {
            removeImageButton.addEventListener("click", () => {
                imageInput.value = "";
                clearPreviewUrl();

                if (existingImagePath) {
                    imagePreview.src = `${API_URL}/uploads/${encodeURIComponent(existingImagePath)}`;
                    imagePreview.style.display = "block";
                } else {
                    imagePreview.removeAttribute("src");
                    imagePreview.style.display = "none";
                }
            });
        }

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (!editorReady) {
                showMessage("Pričekajte da se obrazac učita i provjere vaše ovlasti.");
                return;
            }

            saveButton.disabled = true;
            saveButton.textContent = "Spremanje...";
            message.textContent = "";

            try {
                if (!tinymce.get("news-content")) {
                    throw new Error("TinyMCE editor nije učitan.");
                }

                const newsData = {
                    title: titleInput.value.trim(),
                    category_id: Number(categorySelect.value),
                    summary: summaryInput.value.trim(),
                    content: tinymce.get("news-content").getContent()
                };

                if (canChangeStatus) {
                    newsData.status = statusSelect.value;
                } else if (!newsId) {
                    newsData.status = "nacrt";
                }

                if (!newsData.title || !newsData.category_id || !newsData.summary || !newsData.content.trim()) {
                    throw new Error("Popunite sva obavezna polja.");
                }

                const csrfToken = await getCsrfToken();

                const url = newsId
                    ? `${API_URL}/admin/news/${newsId}`
                    : `${API_URL}/admin/news`;

                const response = await fetch(url, {
                    method: newsId ? "PATCH" : "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "X-CSRF-Token": csrfToken
                    },
                    credentials: "include",
                    body: JSON.stringify(newsData)
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Spremanje novosti nije uspjelo.");
                }

                const savedNewsId = newsId || data.news.id;
                const imageFile = imageInput.files[0];

                if (imageFile) {
                    const imageForm = new FormData();
                    imageForm.append("file", imageFile);

                    const imageResponse = await fetch(
                        `${API_URL}/admin/news/${savedNewsId}/image`,
                        {
                            method: "POST",
                            headers: {
                                "X-CSRF-Token": csrfToken
                            },
                            credentials: "include",
                            body: imageForm
                        }
                    );

                    if (!imageResponse.ok) {
                        let errorData = {};
                        try {
                            errorData = await imageResponse.json();
                        } catch {
                            // Odgovor nije JSON.
                        }
                        throw new Error(errorData.detail || "Novost je spremljena, ali učitavanje slike nije uspjelo.");
                    }
                }

                showMessage("Novost je uspješno spremljena!", "success");

                setTimeout(() => {
                    window.location.href = "news.html";
                }, 1000);

            } catch (error) {
                console.error(error);
                showMessage(error.message || "Došlo je do pogreške.");
            } finally {
                saveButton.disabled = !editorReady;
                saveButton.textContent = newsId
                    ? "Spremi promjene"
                    : "Spremi novost";
            }
        });

        try {
            const userResponse = await fetch(`${API_URL}/me`, { credentials: "include" });
            if (!userResponse.ok) {
                throw new Error("Nije moguće provjeriti ovlasti. Ponovno se prijavite.");
            }
            const { user } = await userResponse.json();
            if (!["urednik", "administrator"].includes(user?.uloga)) {
                throw new Error("Nemate ovlasti za uređivanje novosti.");
            }
            canChangeStatus = user.uloga === "administrator";
            statusSelect.disabled = !canChangeStatus;
            statusSelect.title = canChangeStatus ? "" : "Status novosti može mijenjati samo administrator.";
            if (!canChangeStatus && !newsId) statusSelect.value = "nacrt";

            await loadCategories();

            if (newsId) {
                await loadNews();
            }
            editorReady = true;
            saveButton.disabled = false;
        } catch (error) {
            console.error(error);
            showMessage(error.message);
        }

        window.addEventListener("beforeunload", clearPreviewUrl);
    });
})();

async function loadProfile() {
    const loadingElement = document.getElementById("profile-loading");
    const errorElement = document.getElementById("profile-error");
    const profileContent = document.getElementById("profile-content");

    try {
        const user = window.currentUser;

        if (!user) {
            window.location.href = "login.html";
            return;
        }

        const profileResponse = await fetch(`${API_URL}/me/profile`, { credentials: "include" });
        const profileData = await profileResponse.json();
        if (!profileResponse.ok) throw new Error(profileData.detail || "Nije moguće dohvatiti podatke profila.");
        const { profile } = profileData;

        document.getElementById("profile-username").textContent =
            user.korisnicko_ime;

        document.getElementById("profile-username-input").value = profile.korisnicko_ime || "";
        document.getElementById("profile-email-input").value = profile.email || "";
        document.getElementById("profile-first-name").value = profile.ime || "";
        document.getElementById("profile-last-name").value = profile.prezime || "";

        const countriesResponse = await fetch(`${API_URL}/countries`, { credentials: "include" });
        if (countriesResponse.ok) {
            const { countries } = await countriesResponse.json();
            const countrySelect = document.getElementById("profile-country");
            countries.forEach(country => {
                const option = document.createElement("option");
                option.value = country.id;
                option.textContent = country.naziv;
                countrySelect.appendChild(option);
            });
            countrySelect.value = profile.drzava_id || "";
        }

        document.getElementById("profile-form").dataset.initialValues = JSON.stringify({
            korisnicko_ime: profile.korisnicko_ime || "",
            email: profile.email || "",
            ime: profile.ime || "",
            prezime: profile.prezime || "",
            drzava_id: profile.drzava_id ? String(profile.drzava_id) : ""
        });

        document.getElementById("profile-role").textContent =
            user.uloga;

        profileContent.classList.remove("d-none");

    } catch (error) {
        errorElement.textContent =
            "Došlo je do pogreške pri učitavanju profila.";

        errorElement.classList.remove("d-none");

        console.error("Greška pri učitavanju profila:", error);

    } finally {
        loadingElement.classList.add("d-none");
    }
}

async function updateProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.getElementById("profile-message");
    message.classList.add("d-none");
    message.classList.remove("alert-success", "alert-danger");
    try {
        const previous = JSON.parse(form.dataset.initialValues || "{}");
        const body = {};
        ["korisnicko_ime", "email", "ime", "prezime"].forEach(name => {
            const value = form.elements[name].value.trim();
            if (value !== previous[name]) body[name] = value;
        });
        const countryValue = form.elements.drzava_id.value;
        if (countryValue !== previous.drzava_id) {
            body.drzava_id = countryValue ? Number(countryValue) : null;
        }
        if (Object.keys(body).length === 0) {
            message.textContent = "Nema promjena za spremanje.";
            message.classList.add("alert-success");
            message.classList.remove("d-none");
            return;
        }
        if (!window.csrfToken) throw new Error("Sigurnosna provjera nije uspjela. Osvježite stranicu.");
        const response = await fetch(`${API_URL}/me/profile`, {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json", "X-CSRF-Token": window.csrfToken },
            body: JSON.stringify(body)
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Spremanje profila nije uspjelo.");
        message.textContent = data.message;
        message.classList.add("alert-success");
        form.dataset.initialValues = JSON.stringify({
            korisnicko_ime: form.elements.korisnicko_ime.value.trim(),
            email: form.elements.email.value.trim(),
            ime: form.elements.ime.value.trim(),
            prezime: form.elements.prezime.value.trim(),
            drzava_id: form.elements.drzava_id.value
        });
        const refreshed = await fetch(`${API_URL}/me`, { credentials: "include" });
        if (refreshed.ok) {
            const current = await refreshed.json();
            window.currentUser = current.user;
            document.getElementById("profile-username").textContent = current.user.korisnicko_ime;
        }
    } catch (error) {
        message.textContent = error.message;
        message.classList.add("alert-danger");
    }
    message.classList.remove("d-none");
}

// PROMJENA LOZINKE
async function changePassword(event) {
    event.preventDefault();

    const currentPassword = document.getElementById("current-password").value;
    const newPassword = document.getElementById("new-password").value;
    const confirmNewPassword = document.getElementById("confirm-new-password").value;

    const passwordMessage = document.getElementById("password-message");
    const changePasswordForm = document.getElementById("change-password-form");

    passwordMessage.classList.add("d-none");
    passwordMessage.classList.remove("alert-success", "alert-danger");

    if (newPassword !== confirmNewPassword) {
        passwordMessage.textContent = "Nove lozinke se ne podudaraju.";
        passwordMessage.classList.add("alert-danger");
        passwordMessage.classList.remove("d-none");
        return;
    }

    try {
        const csrfResponse = await fetch(`${API_URL}/csrf-token`, { credentials: "include" });
        if (!csrfResponse.ok) throw new Error("Nije moguće izvršiti sigurnosnu provjeru.");
        const { csrf_token } = await csrfResponse.json();
        if (!csrf_token) throw new Error("Sigurnosni token nije dostupan.");
        const response = await fetch(`${API_URL}/change-password`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRF-Token": csrf_token
            },
            credentials: "include",
            body: JSON.stringify({
                current_password: currentPassword,
                new_password: newPassword,
                confirm_new_password: confirmNewPassword
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Promjena lozinke nije uspjela.");
        }

        passwordMessage.textContent = data.message;
        passwordMessage.classList.add("alert-success");
        passwordMessage.classList.remove("d-none");

        changePasswordForm.reset();
        window.currentUser = null;
        window.csrfToken = null;
        passwordMessage.textContent = "Lozinka je promijenjena. Ponovno se prijavite.";
        setTimeout(() => { window.location.href = "login.html"; }, 1500);

    } catch (error) {
        passwordMessage.textContent = error.message;
        passwordMessage.classList.add("alert-danger");
        passwordMessage.classList.remove("d-none");
    }
}

// INICIJALIZACIJA
window.addEventListener("authReady", () => {
    loadProfile();
});

const changePasswordForm = document.getElementById("change-password-form");

if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", changePassword);
}

document.getElementById("profile-form")?.addEventListener("submit", updateProfile);

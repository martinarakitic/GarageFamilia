window.API_URL = window.location.origin;

const registrationForm = document.getElementById("registration-form");
const registrationMessage = document.getElementById("registration-message");
const countrySelect = document.getElementById("country");

// DOHVAT DRŽAVA
async function loadCountries() {
    try {
        const response = await fetch(`${API_URL}/countries`);
        if (!response.ok) {
            throw new Error("Dohvaćanje država nije uspjelo.");
        }
        const data = await response.json();
        data.countries.forEach(country => {
            const option = document.createElement("option");
            option.value = country.id;
            option.textContent = country.naziv;
            countrySelect.appendChild(option);
        });
    } catch (error) {
        console.error("Greška pri dohvaćanju država:", error);
        showMessage("Nije moguće učitati popis država.", "danger");
    }
}

if (countrySelect) {
    loadCountries();
}

// REGISTRACIJA KORISNIKA
if (registrationForm) {
    registrationForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const submitButton = registrationForm.querySelector(
            'button[type="submit"]'
        );

        const userData = {
            firstName: document.getElementById("firstName").value.trim(),
            lastName: document.getElementById("lastName").value.trim(),
            username: document.getElementById("username").value.trim(),
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("password").value,
            confirmPassword: document.getElementById("confirmpassword").value,
            drzava_id: Number(countrySelect.value)
        };

        registrationMessage.textContent = "";
        registrationMessage.className = "";

        // PROVJERA PODUDARANJA LOZINKI
        if (userData.password !== userData.confirmPassword) {
            showMessage("Lozinke se ne podudaraju.", "danger");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Kreiranje računa...";

        try {
            // DOHVAT CSRF TOKENA
            const csrfResponse = await fetch(`${API_URL}/csrf-token`, {
                method: "GET",
                credentials: "include"
            });

            if (!csrfResponse.ok) {
                throw new Error("Dohvaćanje sigurnosnog tokena nije uspjelo.");
            }

            const csrfData = await csrfResponse.json();
            const csrfToken = csrfData.csrf_token;

            if (!csrfToken) {
                throw new Error("Sigurnosni token nije dostupan.");
            }

            // SLANJE REGISTRACIJE
            const response = await fetch(`${API_URL}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": csrfToken
                },
                credentials: "include",
                body: JSON.stringify(userData)
            });

            const result = await response.json();

            if (response.ok) {
                showMessage(
                    "Račun je uspješno kreiran! Sada se možete prijaviti.",
                    "success"
                );
                registrationForm.reset();
            } else {
                let errorMessage = result.detail;

                if (Array.isArray(errorMessage)) {
                    errorMessage = errorMessage
                        .map(error => error.msg)
                        .join(" ");
                }

                showMessage(
                    errorMessage || "Došlo je do pogreške prilikom registracije.",
                    "danger"
                );
            }
        } catch (error) {
            showMessage(
                "Nije moguće povezati se s poslužiteljem. Pokušajte ponovno.",
                "danger"
            );
            console.error("Registration error:", error);
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Kreiraj račun";
        }
    });
}

// PRIKAZ PORUKA
function showMessage(message, type) {
    registrationMessage.textContent = message;
    registrationMessage.className = `alert alert-${type}`;
}

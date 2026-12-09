
document.addEventListener("DOMContentLoaded", async function () {
    const loggedInUser = JSON.parse(
        sessionStorage.getItem("loggedInUser") ||
        localStorage.getItem("loggedInUser") ||
        "null"
    );

    const user = loggedInUser?.user || loggedInUser;
    const userId = user?.user_id || user?.id;

    // Get authentication token
    function getToken() {
        return sessionStorage.getItem("token") ||
               localStorage.getItem("token");
    }

    const token = getToken();

    if (!userId || !token) {
        window.location.href = "login.html";
        return;
    }

    const get = id => document.getElementById(id);

    const editBtn = get("editBtn");
    const resetBtn = get("resetBtn");
    const logoutBtn = get("logoutBtn");

    const fields = document.querySelectorAll(
        ".profile-main input, .profile-main select"
    );

    const sensBox = get("sensBox");
    const sensitivitySelect = get("sensitivitySelect");
    const addSensitivityBtn = get("addSensitivityBtn");
    const addSensitivityRow = get("addSensitivityRow");
    const messageBox = get("profileMessage");

    let editing = false;
    let sensitivities = [];
    let availableSensitivities = [];
    let savedData = null;

    function authHeaders(json = false) {
        const headers = {
            "Authorization": "Bearer " + getToken()
        };

        if (json) {
            headers["Content-Type"] = "application/json";
        }

        return headers;
    }

    function showMessage(message, success = false) {
        if (!messageBox) return;

        messageBox.textContent = message;
        messageBox.style.color = success ? "green" : "crimson";
    }

    function updateSideCard() {
        if (get("sideName")) {
            get("sideName").textContent = get("pName")?.value || "";
        }

        if (get("sideEmail")) {
            get("sideEmail").textContent = get("pEmail")?.value || "";
        }

        if (get("sideHair")) {
            get("sideHair").textContent = get("pPattern")?.value || "—";
        }

        if (get("sideScalp")) {
            get("sideScalp").textContent = get("pScalp")?.value
                ? get("pScalp").value + " scalp"
                : "—";
        }

        if (get("sidebarName")) {
            get("sidebarName").textContent = get("pName")?.value || "";
        }
    }

    function drawSensitivities() {
        if (!sensBox) return;

        sensBox.replaceChildren();

        if (!sensitivities.length) {
            const empty = document.createElement("span");
            empty.className = "no-sens";
            empty.textContent = "No sensitivities saved.";
            sensBox.appendChild(empty);
            return;
        }

        sensitivities.forEach(name => {
            const chip = document.createElement("span");
            chip.className = "sens-chip";
            chip.appendChild(document.createTextNode(name + " "));

            if (editing) {
                const removeBtn = document.createElement("button");
                removeBtn.type = "button";
                removeBtn.textContent = "×";
                removeBtn.setAttribute("aria-label", "Remove " + name);

                removeBtn.addEventListener("click", function () {
                    sensitivities = sensitivities.filter(
                        item => item !== name
                    );

                    fillSensitivityDropdown();
                    drawSensitivities();
                });

                chip.appendChild(removeBtn);
            }

            sensBox.appendChild(chip);
        });
    }

    function fillSensitivityDropdown() {
        if (!sensitivitySelect) return;

        sensitivitySelect.replaceChildren();

        const first = document.createElement("option");
        first.value = "";
        first.textContent = "Choose a sensitivity";
        sensitivitySelect.appendChild(first);

        availableSensitivities.forEach(name => {
            if (!sensitivities.includes(name)) {
                const option = document.createElement("option");
                option.value = name;
                option.textContent = name;
                sensitivitySelect.appendChild(option);
            }
        });
    }

    function setEditing(value) {
        editing = value;

        fields.forEach(field => {
            field.disabled = !value;
        });

        if (editBtn) {
            editBtn.textContent = value ? "Save changes" : "Edit profile";
        }

        if (addSensitivityRow) {
            addSensitivityRow.style.display = value ? "flex" : "none";
        }

        drawSensitivities();
    }

    async function loadProfile() {
        try {
            showMessage("Loading your profile...");

            const response = await fetch(`/api/profile/${userId}`, {
                headers: authHeaders()
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not load profile.");
            }

            const profileUser = data.user || user;
            const profile = data.profile || {};

            get("pName").value = profileUser.name || "";
            get("pEmail").value = profileUser.email || "";

            let hairPattern = profile.hairPattern || "";
            let scalpType = profile.scalpType || "";
            let concern = data.concern || profile.concern || "";
            let washingFrequency = profile.washingFrequency || "";

            if (!hairPattern || !scalpType || !concern || !washingFrequency) {
                const assessmentResponse = await fetch(
                    `/api/assessments/latest/${userId}`,
                    {
                        headers: authHeaders()
                    }
                );

                if (assessmentResponse.ok) {
                    const assessmentData = await assessmentResponse.json();
                    const answers = assessmentData.answers || {};

                    hairPattern ||= answers.hairType || "";
                    scalpType ||= answers.scalp || "";
                    concern ||= answers.concern || "";
                    washingFrequency ||= answers.washing || "";
                }
            }

            get("pPattern").value = hairPattern;
            get("pScalp").value = scalpType;
            get("pConcern").value = concern;
            get("pWash").value = washingFrequency;

            sensitivities = Array.isArray(data.sensitivities)
                ? data.sensitivities
                : [];

            availableSensitivities = Array.isArray(data.availableSensitivities)
                ? data.availableSensitivities
                : [];

            fillSensitivityDropdown();
            updateSideCard();
            drawSensitivities();

            user.name = profileUser.name;
            user.email = profileUser.email;

            sessionStorage.setItem(
                "loggedInUser",
                JSON.stringify(user)
            );

            localStorage.setItem(
                "loggedInUser",
                JSON.stringify(user)
            );

            savedData = {
                name: profileUser.name || "",
                email: profileUser.email || "",
                hairPattern,
                scalpType,
                concern,
                washingFrequency,
                sensitivities: [...sensitivities]
            };

            showMessage("");

        } catch (error) {
            console.error("Profile loading error:", error);
            showMessage(error.message);
        }
    }

    async function saveProfile() {
        const profileData = {
            name: get("pName").value.trim(),
            email: get("pEmail").value.trim(),
            hairPattern: get("pPattern").value,
            scalpType: get("pScalp").value,
            concern: get("pConcern").value,
            washingFrequency: get("pWash").value,
            sensitivities
        };

        if (Object.values(profileData).some(value =>
            value === "" || value === null || value === undefined
        )) {
            showMessage("Please complete all profile fields.");
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileData.email)) {
            showMessage("Please enter a valid email address.");
            return;
        }

        try {
            editBtn.disabled = true;
            editBtn.textContent = "Saving...";

            const response = await fetch(`/api/profile/${userId}`, {
                method: "PUT",
                headers: authHeaders(true),
                body: JSON.stringify(profileData)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not save profile.");
            }

            user.name = profileData.name;
            user.email = profileData.email;

            sessionStorage.setItem(
                "loggedInUser",
                JSON.stringify(user)
            );

            localStorage.setItem(
                "loggedInUser",
                JSON.stringify(user)
            );

            savedData = {
                ...profileData,
                sensitivities: [...sensitivities]
            };

            updateSideCard();
            setEditing(false);
            fillSensitivityDropdown();

            showMessage("Profile updated successfully!", true);

        } catch (error) {
            console.error("Profile save error:", error);
            showMessage(error.message);
        } finally {
            editBtn.disabled = false;
            editBtn.textContent = editing ? "Save changes" : "Edit profile";
        }
    }

    if (addSensitivityBtn) {
        addSensitivityBtn.addEventListener("click", function () {
            const selected = sensitivitySelect?.value;

            if (!selected || sensitivities.includes(selected)) return;

            sensitivities.push(selected);
            fillSensitivityDropdown();
            drawSensitivities();
        });
    }

    if (editBtn) {
        editBtn.addEventListener("click", function () {
            if (editing) {
                saveProfile();
            } else {
                setEditing(true);
                showMessage("");
            }
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener("click", function () {
            if (!savedData) return;

            get("pName").value = savedData.name;
            get("pEmail").value = savedData.email;
            get("pPattern").value = savedData.hairPattern;
            get("pScalp").value = savedData.scalpType;
            get("pConcern").value = savedData.concern;
            get("pWash").value = savedData.washingFrequency;

            sensitivities = [...savedData.sensitivities];

            fillSensitivityDropdown();
            updateSideCard();
            setEditing(false);

            showMessage("Your unsaved changes were discarded.", true);
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener("click", function () {
            sessionStorage.removeItem("loggedInUser");
            sessionStorage.removeItem("token");
            sessionStorage.removeItem("assessmentId");

            localStorage.removeItem("loggedInUser");
            localStorage.removeItem("token");

            window.location.href = "login.html";
        });
    }

    document.querySelectorAll(".sidebar a, nav a").forEach(link => {
        const href = link.getAttribute("href");

        if (href && href !== "#" && !href.startsWith("javascript:")) {
            link.addEventListener("click", function (event) {
                event.preventDefault();
                window.location.href = href;
            });
        }
    });

    fields.forEach(field => {
        field.addEventListener("change", updateSideCard);
        field.addEventListener("input", updateSideCard);
    });

    setEditing(false);
    await loadProfile();
});

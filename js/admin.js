
const API_URL = "/api/admin/products";

const rows = document.getElementById("rows");
const statProducts = document.getElementById("statProducts");

const prodModal = document.getElementById("prodModal");
const delModal = document.getElementById("delModal");

const modalTitle = document.getElementById("modalTitle");
const saveBtn = document.getElementById("saveBtn");

const aName = document.getElementById("aName");
const aBrand = document.getElementById("aBrand");
const aCategory = document.getElementById("aCategory");
const aPrice = document.getElementById("aPrice");
const aReason = document.getElementById("aReason");
const aFile = document.getElementById("aFile");
const preview = document.getElementById("preview");

let items = [];
let editingId = null;
let deletingId = null;
let pendingImg = "";
let query = "";

function getToken() {
    return localStorage.getItem("token") ||
        sessionStorage.getItem("token");
}

function getLoggedInUser() {
    try {
        return JSON.parse(
            localStorage.getItem("loggedInUser") ||
            sessionStorage.getItem("loggedInUser") ||
            "null"
        );
    } catch (error) {
        return null;
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (character) {
        const replacements = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return replacements[character];
    });
}

function imageHTML(image) {
    if (!image) {
        return '<div class="noimg"><i class="bi bi-box-seam"></i></div>';
    }

    return '<img src="' + escapeHTML(image) + '" alt="Product image">';
}

async function apiRequest(url, options = {}) {
    const token = getToken();

    if (!token) {
        alert("Please log in first.");
        window.location.href = "admin-login.html";
        throw new Error("No login token.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token,
            ...(options.headers || {})
        }
    });

    let data = {};

    try {
        data = await response.json();
    } catch (error) {
        data = {};
    }

    if (response.status === 401 || response.status === 403) {
        alert(data.message || "You are not allowed to access the admin panel.");

        if (response.status === 401) {
            localStorage.removeItem("token");
            sessionStorage.removeItem("token");
            window.location.href = "admin-login.html";
        }

        throw new Error(data.message || "Access denied.");
    }

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// -------------------- LOAD PRODUCTS --------------------

async function loadProducts() {
    rows.innerHTML =
        '<tr><td colspan="5">Loading products...</td></tr>';

    try {
        items = await apiRequest(API_URL);
        render();
    } catch (error) {
        console.error("Product loading error:", error);
        rows.innerHTML =
            '<tr><td colspan="5">Could not load products. Please refresh.</td></tr>';
    }
}

// -------------------- LOAD DASHBOARD STATISTICS --------------------

async function loadSummary() {
    try {
        const summary = await apiRequest("/api/admin/summary");

        if (statProducts) {
            statProducts.textContent = summary.totalProducts;
        }

        // Update the existing Users card if it has a suitable number element.
        const userNumber = document.getElementById("statUsers");

        if (userNumber) {
            userNumber.textContent = summary.totalUsers;
        }

        const assessmentNumber = document.getElementById("statAssessments");

        if (assessmentNumber) {
            assessmentNumber.textContent = summary.totalAssessments;
        }
    } catch (error) {
        console.error("Admin summary error:", error);
    }
}

// -------------------- RENDER PRODUCTS --------------------

function render() {
    const list = items.filter(function (product) {
        const text = [
            product.product_name,
            product.brand,
            product.category,
            product.short_description
        ].join(" ").toLowerCase();

        return text.includes(query.toLowerCase());
    });

    if (!list.length) {
        rows.innerHTML =
            '<tr><td colspan="5">No products found.</td></tr>';
    } else {
        rows.innerHTML = list.map(function (product) {
            const id = Number(product.product_id);

            const name = escapeHTML(product.product_name);
            const brand = escapeHTML(product.brand || "No brand");
            const category = escapeHTML(product.category || "");
            const reason = escapeHTML(product.short_description || "");
            const image = imageHTML(product.image_url);

            const status = Number(product.is_active) === 1
                ? "Active"
                : "Inactive";

            return `
                <tr>
                    <td>
                        <div class="a-prod">
                            ${image}
                            <div>
                                <b>${name}</b>
                                <small>${brand}</small>
                            </div>
                        </div>
                    </td>
                    <td>${category}</td>
                    <td>${reason}</td>
                    <td><span class="status">${status}</span></td>
                    <td class="a-actions">
                        <button class="icon-btn" onclick="openEdit(${id})"
                            aria-label="Edit product">
                            <i class="bi bi-pencil"></i>
                        </button>
                        <button class="icon-btn del" onclick="openDelete(${id})"
                            aria-label="Delete product">
                            <i class="bi bi-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    if (statProducts) {
        statProducts.textContent = items.length;
    }
}

// -------------------- IMAGE PREVIEW --------------------

function showPreview() {
    preview.innerHTML = pendingImg
        ? '<img src="' + escapeHTML(pendingImg) + '" alt="Preview">'
        : '<i class="bi bi-box-seam"></i>';
}

// -------------------- FORM VALIDATION --------------------

function checkForm() {
    saveBtn.disabled = !(
        aName.value.trim() &&
        aBrand.value.trim() &&
        aCategory.value.trim() &&
        aPrice.value !== ""
    );
}

// -------------------- ADD PRODUCT --------------------

function openAdd() {
    editingId = null;
    pendingImg = "";

    modalTitle.textContent = "Add product";
    saveBtn.textContent = "Add product";

    aName.value = "";
    aBrand.value = "";
    aCategory.value = "Shampoo";
    aPrice.value = 24;
    aReason.value = "";
    aFile.value = "";

    showPreview();
    checkForm();

    prodModal.classList.add("open");
}

// -------------------- EDIT PRODUCT --------------------

function openEdit(id) {
    const product = items.find(function (item) {
        return Number(item.product_id) === Number(id);
    });

    if (!product) return;

    editingId = Number(id);
    pendingImg = product.image_url || "";

    modalTitle.textContent = "Edit product";
    saveBtn.textContent = "Save changes";

    aName.value = product.product_name || "";
    aBrand.value = product.brand || "";
    aCategory.value = product.category || "Shampoo";
    aPrice.value = product.price ?? 0;
    aReason.value = product.short_description || "";

    aFile.value = "";

    showPreview();
    checkForm();

    prodModal.classList.add("open");
}

function closeProd() {
    prodModal.classList.remove("open");
}

// -------------------- IMAGE UPLOAD --------------------

aFile.addEventListener("change", function () {
    const file = aFile.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert("Please select an image file.");
        aFile.value = "";
        return;
    }

    if (file.size > 4 * 1024 * 1024) {
        alert("Please choose an image smaller than 4 MB.");
        aFile.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = function (event) {
        pendingImg = event.target.result;
        showPreview();
    };

    reader.onerror = function () {
        alert("Could not read this image.");
    };

    reader.readAsDataURL(file);
});

// -------------------- SAVE PRODUCT --------------------

document.getElementById("prodForm").addEventListener("submit", async function (e) {
    e.preventDefault();

    const productData = {
        name: aName.value.trim(),
        brand: aBrand.value.trim(),
        category: aCategory.value,
        price: Number(aPrice.value),
        reason: aReason.value.trim(),
        img: pendingImg
    };

    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";

    try {
        if (editingId === null) {
            await apiRequest(API_URL, {
                method: "POST",
                body: JSON.stringify(productData)
            });
        } else {
            await apiRequest(API_URL + "/" + editingId, {
                method: "PUT",
                body: JSON.stringify(productData)
            });
        }

        closeProd();

        await loadProducts();
        await loadSummary();

        alert(
            editingId === null
                ? "Product added successfully!"
                : "Product updated successfully!"
        );
    } catch (error) {
        console.error("Product save error:", error);
        alert(error.message || "Could not save product.");
    } finally {
        saveBtn.textContent =
            editingId === null ? "Add product" : "Save changes";

        checkForm();
    }
});

// -------------------- DELETE PRODUCT --------------------

function openDelete(id) {
    const product = items.find(function (item) {
        return Number(item.product_id) === Number(id);
    });

    if (!product) return;

    deletingId = Number(id);

    document.getElementById("delName").textContent =
        product.product_name;

    delModal.classList.add("open");
}

function closeDel() {
    delModal.classList.remove("open");
}

document.getElementById("delConfirm").addEventListener("click", async function () {
    if (!deletingId) return;

    const button = this;
    button.disabled = true;

    try {
        await apiRequest(API_URL + "/" + deletingId, {
            method: "DELETE"
        });

        closeDel();
        deletingId = null;

        await loadProducts();
        await loadSummary();

        alert("Product deleted successfully!");
    } catch (error) {
        console.error("Product delete error:", error);
        alert(error.message || "Could not delete product.");
    } finally {
        button.disabled = false;
    }
});

// -------------------- BUTTONS AND MODALS --------------------

document.getElementById("addBtn").addEventListener("click", openAdd);

document.getElementById("closeProd").addEventListener("click", closeProd);
document.getElementById("cancelProd").addEventListener("click", closeProd);

document.getElementById("closeDel").addEventListener("click", closeDel);
document.getElementById("cancelDel").addEventListener("click", closeDel);

prodModal.addEventListener("click", function (e) {
    if (e.target === prodModal) closeProd();
});

delModal.addEventListener("click", function (e) {
    if (e.target === delModal) closeDel();
});

// -------------------- SEARCH --------------------

document.getElementById("adminSearch").addEventListener("input", function (e) {
    query = e.target.value;
    render();
});

// -------------------- FORM INPUTS --------------------

aName.addEventListener("input", checkForm);
aBrand.addEventListener("input", checkForm);
aCategory.addEventListener("change", checkForm);
aPrice.addEventListener("input", checkForm);

// -------------------- START ADMIN PANEL --------------------

const loggedInUser = getLoggedInUser();

if (!getToken() || !loggedInUser) {
    alert("Please log in to access the admin panel.");
    window.location.href = "admin-login.html";
} else if (loggedInUser.role !== "admin") {
    alert("Admin access only.");
    window.location.href = "dashboard.html";
} else {
    loadProducts();
    loadSummary();
}

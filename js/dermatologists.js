
let doctors = [];

let search = "";
let place = "All locations";

const grid = document.getElementById("docGrid");
const noResults = document.getElementById("noResults");
const modal = document.getElementById("docModal");
const box = document.getElementById("docBox");

async function loadDoctors() {
    try {
        const response = await fetch("/api/dermatologists");

        if (!response.ok) {
            throw new Error("Failed to load doctors");
        }

        doctors = await response.json();
        render();

    } catch (error) {
        console.error("Doctor loading error:", error);
        grid.innerHTML = "<p>Could not load dermatologist information.</p>";
    }
}

function render() {
    const list = doctors.filter(function (d) {
        const okSearch = (d.name + " " + d.specialty)
            .toLowerCase()
            .includes(search.toLowerCase());

        const okLocation =
            place === "All locations" || d.city === place;

        return okSearch && okLocation;
    });

    noResults.style.display = list.length === 0 ? "block" : "none";

    grid.innerHTML = list.map(function (d) {
        return '<div class="derma-card">' +
            '<img src="' + d.image_url + '" alt="' + d.name + '">' +
            '<div class="derma-info">' +
                "<h4>" + d.name + "</h4>" +
                '<div class="derma-spec">' + d.specialty + "</div>" +
                '<div class="derma-line"><i class="bi bi-heart-pulse"></i> ' + d.years + " years</div>" +
                '<div class="derma-line"><i class="bi bi-house-door"></i> ' + d.city + "</div>" +
            "</div>" +
            '<button class="btn-line" onclick="openDoctor(' + d.id + ')">View profile</button>' +
        "</div>";
    }).join("");
}

function openDoctor(id) {
    const d = doctors.find(function (x) {
        return x.id === id;
    });

    if (!d) return;

    box.innerHTML =
        '<div class="modal-top"><h3>' + d.name + '</h3>' +
        '<button type="button" onclick="closeDoctor()">&times;</button></div>' +
        '<div class="doc-pop">' +
            '<img src="' + d.image_url + '" alt="' + d.name + '">' +
            "<div>" +
                '<span class="tag-sm gold">Dermatologist</span>' +
                "<h4>" + d.specialty + "</h4>" +
                "<p>" + (d.description || "Professional dermatologist information.") + "</p>" +
                '<div class="derma-line"><i class="bi bi-heart-pulse"></i> ' + d.years + " years experience</div>" +
                '<div class="derma-line"><i class="bi bi-house-door"></i> ' + d.city + "</div>" +
            "</div>" +
        "</div>";

    modal.classList.add("open");
}

function closeDoctor() {
    modal.classList.remove("open");
}

modal.addEventListener("click", function (e) {
    if (e.target === modal) closeDoctor();
});

document.getElementById("docSearch").addEventListener("input", function (e) {
    search = e.target.value;
    render();
});

document.getElementById("locSelect").addEventListener("change", function (e) {
    place = e.target.value;
    render();
});

loadDoctors();

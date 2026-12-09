
const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const icons = {
  "Hair wash": "droplet",
  "Conditioning": "droplet-half",
  "Scalp oil": "flower1",
  "Hair mask": "stars",
  "Scalp massage": "hand-index"
};

const calGrid = document.getElementById("calGrid");
const calTitle = document.getElementById("calTitle");
const calCount = document.getElementById("calCount");
const dayDate = document.getElementById("dayDate");
const dayName = document.getElementById("dayName");
const dayList = document.getElementById("dayList");
const modal = document.getElementById("modal");
const addForm = document.getElementById("addForm");
const saveButton = document.getElementById("saveActivityBtn");

// Get logged-in user
function getLoggedInUser() {
  try {
    const savedUser =
      sessionStorage.getItem("loggedInUser") ||
      localStorage.getItem("loggedInUser");

    if (!savedUser) return null;

    const user = JSON.parse(savedUser);
    return user.user || user;
  } catch (error) {
    return null;
  }
}

// Get authentication token
function getToken() {
  return sessionStorage.getItem("token") ||
         localStorage.getItem("token");
}

// Authentication headers
function authHeaders(json = false) {
  const headers = {
    "Authorization": "Bearer " + getToken()
  };

  if (json) {
    headers["Content-Type"] = "application/json";
  }

  return headers;
}

const loggedInUser = getLoggedInUser();

const userId = loggedInUser
  ? Number(loggedInUser.user_id || loggedInUser.userId || loggedInUser.id)
  : NaN;

let activities = [];

const today = new Date();
let viewYear = today.getFullYear();
let viewMonth = today.getMonth();

function pad(number) {
  return String(number).padStart(2, "0");
}

function makeKey(year, month, day) {
  return year + "-" + pad(month + 1) + "-" + pad(day);
}

let selected = makeKey(
  today.getFullYear(),
  today.getMonth(),
  today.getDate()
);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, function (character) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[character];
  });
}

function formatTime(time) {
  if (!time) return "Anytime";

  const parts = String(time).slice(0, 5).split(":");

  if (parts.length !== 2) return "Anytime";

  let hour = Number(parts[0]);
  const minute = parts[1];

  const ampm = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;

  return hour + ":" + minute + " " + ampm;
}

function getActivitiesForDate(dateKey) {
  return activities.filter(function (activity) {
    return String(activity.log_date).slice(0, 10) === dateKey;
  });
}

// Draw the month
function renderCalendar() {
  calTitle.textContent = monthNames[viewMonth] + " " + viewYear;

  const firstDay =
    (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

  const daysInMonth =
    new Date(viewYear, viewMonth + 1, 0).getDate();

  let html = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    .map(function (day) {
      return '<div class="cal-dow">' + day + "</div>";
    }).join("");

  for (let i = 0; i < firstDay; i++) {
    html += '<div class="cal-day empty"></div>';
  }

  let monthTotal = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const key = makeKey(viewYear, viewMonth, day);
    const list = getActivitiesForDate(key);

    monthTotal += list.length;

    let dot = "";

    if (list.length > 0) {
      const allDone = list.every(function (activity) {
        return Number(activity.is_completed) === 1;
      });

      dot = '<span class="dot ' +
        (allDone ? "done" : "upcoming") +
        '"></span>';
    }

    html +=
      '<button type="button" class="cal-day ' +
      (key === selected ? "selected" : "") +
      '" data-date="' + key + '">' +
      day + dot + "</button>";
  }

  calGrid.innerHTML = html;
  calCount.textContent = monthTotal + " activities this month";
}

// Draw selected day's activities
function renderDay() {
  const parts = selected.split("-");

  const date = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2])
  );

  dayName.textContent =
    date.toLocaleDateString("en-US", { weekday: "long" });

  dayDate.textContent =
    monthNames[date.getMonth()] + " " + date.getDate();

  const list = getActivitiesForDate(selected);

  if (list.length === 0) {
    dayList.innerHTML =
      '<p class="empty-day">Nothing planned for this day.</p>';
    return;
  }

  dayList.innerHTML = list.map(function (activity) {
    const completed = Number(activity.is_completed) === 1;
    const icon = icons[activity.activity] || "droplet";

    return `
      <div class="task">
        <div class="task-icon">
          <i class="bi bi-${icon}"></i>
        </div>

        <div class="task-info">
          <b>${escapeHTML(activity.activity)}</b>
          <small>
            ${escapeHTML(formatTime(activity.activity_time))}
            ${activity.notes ? " · " + escapeHTML(activity.notes) : ""}
          </small>
        </div>

        <button
          type="button"
          class="tick ${completed ? "on" : ""}"
          data-log-id="${Number(activity.log_id)}"
        >
          <i class="bi bi-check2"></i>
        </button>
      </div>
    `;
  }).join("");
}

function selectDay(key) {
  selected = key;
  renderCalendar();
  renderDay();
}

// Load activities from MySQL
async function loadActivities() {
  if (!Number.isInteger(userId) || userId <= 0 || !getToken()) {
    calTitle.textContent = "Please log in";
    calCount.textContent = "Your activities need an account.";

    dayList.innerHTML =
      '<p class="empty-day">Please log in first, then open your calendar.</p>';

    return;
  }

  try {
    const response = await fetch(
      "/api/hair-care-logs/" + userId,
      {
        method: "GET",
        headers: authHeaders()
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not load activities.");
    }

    activities = Array.isArray(data) ? data : data.logs || [];

    renderCalendar();
    renderDay();

  } catch (error) {
    console.error("Calendar loading error:", error);

    calTitle.textContent = "Calendar unavailable";
    calCount.textContent = "Could not load activities.";

    dayList.innerHTML =
      '<p class="empty-day">' + escapeHTML(error.message) + '</p>';
  }
}

// Open and close popup
function openModal() {
  document.getElementById("fDate").value = selected;
  modal.classList.add("open");
}

function closeModal() {
  modal.classList.remove("open");
}

document.getElementById("openModalTop")
  .addEventListener("click", openModal);

document.getElementById("openModalDay")
  .addEventListener("click", openModal);

document.getElementById("closeX")
  .addEventListener("click", closeModal);

document.getElementById("cancelBtn")
  .addEventListener("click", closeModal);

modal.addEventListener("click", function (event) {
  if (event.target === modal) closeModal();
});

// Previous month
document.getElementById("prevBtn")
  .addEventListener("click", function () {
    viewMonth--;

    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear--;
    }

    renderCalendar();
  });

// Next month
document.getElementById("nextBtn")
  .addEventListener("click", function () {
    viewMonth++;

    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear++;
    }

    renderCalendar();
  });

// Select a date
calGrid.addEventListener("click", function (event) {
  const button = event.target.closest("[data-date]");

  if (!button) return;

  selectDay(button.dataset.date);
});

// Mark activity completed or upcoming
dayList.addEventListener("click", async function (event) {
  const button = event.target.closest("[data-log-id]");

  if (!button) return;

  const activity = activities.find(function (item) {
    return Number(item.log_id) === Number(button.dataset.logId);
  });

  if (!activity) return;

  const newStatus =
    Number(activity.is_completed) === 1 ? 0 : 1;

  button.disabled = true;

  try {
    const response = await fetch(
      "/api/hair-care-logs/" + activity.log_id,
      {
        method: "PATCH",
        headers: authHeaders(true),
        body: JSON.stringify({
          user_id: userId,
          is_completed: newStatus
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not update activity.");
    }

    activity.is_completed = newStatus;

    renderCalendar();
    renderDay();

  } catch (error) {
    alert(error.message);
    button.disabled = false;
  }
});

// Add a new activity
addForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  if (!Number.isInteger(userId) || userId <= 0 || !getToken()) {
    alert("Please log in before adding an activity.");
    return;
  }

  const activity =
    document.getElementById("fActivity").value;

  const date =
    document.getElementById("fDate").value;

  const time =
    document.getElementById("fTime").value;

  const notes =
    document.getElementById("fNotes").value.trim();

  if (!date) {
    alert("Please select a date.");
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  try {
    const response = await fetch("/api/hair-care-logs", {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        user_id: userId,
        activity: activity,
        log_date: date,
        activity_time: time || null,
        notes: notes
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not save activity.");
    }

    const newActivity = data.activity || data;
    activities.push(newActivity);

    const parts = date.split("-");

    viewYear = Number(parts[0]);
    viewMonth = Number(parts[1]) - 1;
    selected = date;

    renderCalendar();
    renderDay();

    closeModal();
    addForm.reset();

  } catch (error) {
    alert(error.message);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Add activity";
  }
});

// Show logged-in user
const calendarUserName = document.getElementById("calendarUserName");
const calendarUserInfo = document.getElementById("calendarUserInfo");

if (calendarUserName) {
  calendarUserName.textContent = loggedInUser?.name || "My account";
}

if (calendarUserInfo && loggedInUser?.name) {
  calendarUserInfo.textContent =
    loggedInUser.email || "Hair care routine";
}

// Start
loadActivities();

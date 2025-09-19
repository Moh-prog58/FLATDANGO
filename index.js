(() => {
  const POSSIBLE_BASES = [
    "http://127.0.0.1:3001",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://localhost:3000"
  ];

  let BASE_URL = null;
  let allFilms = [];
  let currentFilm = null;

  const filmsList = document.getElementById("films");
  const poster = document.getElementById("poster");
  const titleEl = document.getElementById("title");
  const runtimeEl = document.getElementById("runtime");
  const showtimeEl = document.getElementById("showtime");
  const ticketsEl = document.getElementById("available-tickets") || document.getElementById("tickets");
  const descriptionEl = document.getElementById("description");
  const buyBtn = document.getElementById("buy-ticket");

  if (!filmsList || !poster || !titleEl || !runtimeEl || !showtimeEl || !ticketsEl || !descriptionEl || !buyBtn) {
    console.error("One or more required DOM elements are missing. Check your HTML element ids.");
  }

  async function detectBaseUrl() {
    for (const base of POSSIBLE_BASES) {
      try {
        const res = await fetch(`${base}/films`);
        if (res.ok) {
          BASE_URL = base;
          console.log("Using JSON server at", BASE_URL);
          return;
        }
      } catch (e) {
      }
    }
    alert(
      "Could not find json-server at the expected local addresses.\n" +
      "Make sure you started json-server (e.g. `json-server --watch db.json --port 3001`).\n" +
      "Check console for attempted URLs."
    );
    console.error("No json-server detected at tried addresses:", POSSIBLE_BASES);
  }

  async function fetchAllFilms() {
    try {
      const res = await fetch(`${BASE_URL}/films`);
      if (!res.ok) throw new Error("Fetch films failed: " + res.status);
      const films = await res.json();
      allFilms = films;
      renderFilmList(films);
      if (films.length > 0) {
        showMovieDetails(films[0]); 
      } else {
        clearDetails();
      }
    } catch (err) {
      console.error("fetchAllFilms error:", err);
      alert("Failed to load films. See console for details.");
    }
  }

  function renderFilmList(films) {
    filmsList.innerHTML = "";
    films.forEach(film => {
      const li = document.createElement("li");
      li.className = "film-item";
      li.dataset.id = film.id;

      const thumb = document.createElement("img");
      thumb.className = "mini-thumb";
      thumb.src = film.poster;
      thumb.alt = `${film.title} thumbnail`;
      thumb.style.width = "48px";
      thumb.style.height = "64px";
      thumb.style.objectFit = "cover";
      thumb.style.borderRadius = "6px";
      thumb.style.marginRight = "10px";

      const titleWrap = document.createElement("div");
      titleWrap.textContent = film.title;

      li.style.display = "flex";
      li.style.alignItems = "center";
      li.appendChild(thumb);
      li.appendChild(titleWrap);

      li.addEventListener("click", () => {
        showMovieDetailsById(film.id);
      });

      if ((film.capacity - film.tickets_sold) <= 0) {
        li.classList.add("sold-out");
      }

      filmsList.appendChild(li);
    });
  }

  function showMovieDetailsById(id) {
    const film = allFilms.find(f => String(f.id) === String(id));
    if (film) {
      showMovieDetails(film);

      fetch(`${BASE_URL}/films/${id}`)
        .then(r => r.json())
        .then(f => showMovieDetails(f))
        .catch(e => {
          console.error("Failed to fetch single film:", e);
          alert("Failed to load film details. See console.");
        });
    }
  }

  function showMovieDetails(film) {
    currentFilm = film;
    if (poster) poster.src = film.poster || "";
    if (titleEl) titleEl.textContent = film.title || "";
    if (runtimeEl) runtimeEl.textContent = film.runtime || "";
    if (showtimeEl) showtimeEl.textContent = film.showtime || "";
    if (descriptionEl) descriptionEl.textContent = film.description || "";

    const available = Math.max(0, film.capacity - film.tickets_sold);
    if (ticketsEl) ticketsEl.textContent = String(available);

    if (buyBtn) {
      buyBtn.disabled = available <= 0;
      buyBtn.textContent = available > 0 ? "Buy Ticket" : "Sold Out";
    }

    const items = filmsList.querySelectorAll("li");
    items.forEach(it => it.classList.remove("selected"));
    const selected = filmsList.querySelector(`li[data-id="${film.id}"]`);
    if (selected) selected.classList.add("selected");
  }

  function clearDetails() {
    if (poster) poster.src = "";
    if (titleEl) titleEl.textContent = "";
    if (runtimeEl) runtimeEl.textContent = "";
    if (showtimeEl) showtimeEl.textContent = "";
    if (ticketsEl) ticketsEl.textContent = "";
    if (descriptionEl) descriptionEl.textContent = "";
    if (buyBtn) { buyBtn.disabled = true; buyBtn.textContent = "Buy Ticket"; }
  }

  async function handleBuy() {
    if (!currentFilm) return;
    const availableBefore = Math.max(0, currentFilm.capacity - currentFilm.tickets_sold);
    if (availableBefore <= 0) {
      if (buyBtn) { buyBtn.disabled = true; buyBtn.textContent = "Sold Out"; }
      return;
    }

    currentFilm.tickets_sold += 1;
    const availableAfter = Math.max(0, currentFilm.capacity - currentFilm.tickets_sold);
    if (ticketsEl) ticketsEl.textContent = String(availableAfter);
    if (availableAfter <= 0 && buyBtn) { buyBtn.disabled = true; buyBtn.textContent = "Sold Out"; }

    try {

        
      const patchRes = await fetch(`${BASE_URL}/films/${currentFilm.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tickets_sold: currentFilm.tickets_sold })
      });
      if (!patchRes.ok) throw new Error("Patch failed: " + patchRes.status);
      const updated = await patchRes.json();

      
      const idx = allFilms.findIndex(f => String(f.id) === String(updated.id));
      if (idx > -1) allFilms[idx] = updated;


      const postRes = await fetch(`${BASE_URL}/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ film_id: updated.id, number_of_tickets: 1 })
      });
      if (!postRes.ok) throw new Error("Ticket POST failed: " + postRes.status);
      // success
      console.log("Ticket bought and recorded.");
    } catch (err) {
      console.error("Buy flow failed:", err);

      currentFilm.tickets_sold = currentFilm.tickets_sold - 1;
      const revertAvailable = Math.max(0, currentFilm.capacity - currentFilm.tickets_sold);
      if (ticketsEl) ticketsEl.textContent = String(revertAvailable);
      if (buyBtn) { buyBtn.disabled = false; buyBtn.textContent = "Buy Ticket"; }
      alert("Unable to complete purchase. See console for details.");
    }
  }

  async function init() {
    await detectBaseUrl();
    if (!BASE_URL) return; // user already alerted

    // wire buy button
    if (buyBtn) buyBtn.addEventListener("click", handleBuy);

    // load films
    await fetchAllFilms();
  }

  // run
  init();

})();

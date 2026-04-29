const STATUS_LABELS = {
  LC: "Préoccupation mineure",
  NT: "Quasi menacée",
  VU: "Vulnérable",
  EN: "En danger",
  CR: "En danger critique"
};

const HABITAT_COLORS = {
  terre: "#7CB342",
  mer: "#0288D1",
  "eau-douce": "#4FC3F7",
  air: "#FFB74D"
};

const HABITAT_EMOJI = {
  terre: "🌳",
  mer: "🌊",
  "eau-douce": "💧",
  air: "🦅"
};

let animals = [];
let globe;
let currentFilter = "all";
let voiceEnabled = false;
let frenchVoice = null;
const imageCache = new Map();

function loadFrenchVoice() {
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return;
  const preferred = ["Amélie", "Thomas", "Audrey", "Marie", "Aurélie"];
  for (const name of preferred) {
    const v = voices.find(v => v.name.includes(name));
    if (v) { frenchVoice = v; return; }
  }
  frenchVoice = voices.find(v => v.lang === "fr-FR") || voices.find(v => v.lang.startsWith("fr")) || null;
}

if (typeof speechSynthesis !== "undefined") {
  loadFrenchVoice();
  speechSynthesis.addEventListener("voiceschanged", loadFrenchVoice);
}

function speak(text, opts = {}) {
  if (typeof speechSynthesis === "undefined") return null;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "fr-FR";
  if (frenchVoice) u.voice = frenchVoice;
  u.rate = opts.rate ?? 0.95;
  u.pitch = opts.pitch ?? 1.0;
  if (opts.onstart) u.onstart = opts.onstart;
  if (opts.onend) u.onend = opts.onend;
  speechSynthesis.speak(u);
  return u;
}

function stopSpeak() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

async function init() {
  const loading = document.getElementById("loading");
  loading.textContent = "Chargement des animaux…";

  const response = await fetch("animals.json");
  animals = await response.json();

  loading.textContent = "Téléchargement des photos…";
  await Promise.all(animals.map(async a => {
    a.image = await fetchWikiImage(a.wiki);
  }));

  buildGlobe();
  setupFilters();
  setupQuiz();
  setupSidebar();
  setupVoiceToggle();

  loading.classList.add("hidden");
}

function setupVoiceToggle() {
  const btn = document.getElementById("voice-btn");
  btn.addEventListener("click", () => {
    voiceEnabled = !voiceEnabled;
    btn.setAttribute("aria-pressed", String(voiceEnabled));
    if (!voiceEnabled) stopSpeak();
  });
}

function buildGlobe() {
  const container = document.getElementById("globe");

  globe = Globe()(container)
    .globeImageUrl("https://unpkg.com/three-globe@2.31.0/example/img/earth-blue-marble.jpg")
    .bumpImageUrl("https://unpkg.com/three-globe@2.31.0/example/img/earth-topology.png")
    .backgroundColor("rgba(0,0,0,0)")
    .showAtmosphere(true)
    .atmosphereColor("#88CCFF")
    .atmosphereAltitude(0.18)
    .htmlElementsData(getFilteredAnimals())
    .htmlLat(d => d.lat)
    .htmlLng(d => d.lng)
    .htmlElement(d => {
      const el = document.createElement("div");
      el.className = "globe-marker";
      el.style.borderColor = HABITAT_COLORS[d.habitat];
      if (d.image) {
        el.style.backgroundImage = `url("${d.image}")`;
      } else {
        el.style.background = HABITAT_COLORS[d.habitat];
        el.innerHTML = `<span class="marker-fallback">${HABITAT_EMOJI[d.habitat]}</span>`;
      }
      el.title = d.name;
      el.addEventListener("click", e => {
        e.stopPropagation();
        e.preventDefault();
        showAnimal(d);
        focusGlobeOn(d);
      });
      return el;
    });

  globe.controls().autoRotate = false;
  globe.controls().enableZoom = true;

  resizeGlobe();
  window.addEventListener("resize", resizeGlobe);

  globe.pointOfView({ lat: 20, lng: 10, altitude: 2.5 }, 0);
}

function resizeGlobe() {
  const container = document.getElementById("globe");
  if (globe && container) {
    globe.width(container.clientWidth);
    globe.height(container.clientHeight);
  }
}

function focusGlobeOn(animal) {
  globe.pointOfView({ lat: animal.lat, lng: animal.lng, altitude: 1.6 }, 1200);
}

function getFilteredAnimals() {
  return currentFilter === "all"
    ? animals
    : animals.filter(a => a.habitat === currentFilter);
}

function refreshGlobe() {
  globe.htmlElementsData(getFilteredAnimals());
}

async function fetchWikiImage(wikiTitle) {
  if (imageCache.has(wikiTitle)) return imageCache.get(wikiTitle);
  try {
    const url = `https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Wiki fetch failed");
    const data = await res.json();
    const img = data.thumbnail?.source || data.originalimage?.source || null;
    imageCache.set(wikiTitle, img);
    return img;
  } catch (e) {
    imageCache.set(wikiTitle, null);
    return null;
  }
}

function buildAnimalSpeechText(animal) {
  return `${animal.name}. ${animal.description} Le saviez-vous ? ${animal.facts.join(". ")}.`;
}

function showAnimal(animal) {
  const card = document.getElementById("animal-card");
  const imgHtml = animal.image
    ? `<img class="card-image" src="${animal.image}" alt="${animal.name}" />`
    : `<div class="image-placeholder">🐾</div>`;
  card.innerHTML = `
    ${imgHtml}
    <div class="card-body">
      <h2>${animal.name}</h2>
      <div class="scientific">${animal.scientific}</div>
      <div class="tags">
        <span class="tag">${HABITAT_EMOJI[animal.habitat]} ${animal.habitat}</span>
        <span class="tag">${animal.category}</span>
        <span class="tag">${animal.region}</span>
      </div>
      <span class="status status-${animal.status}">${STATUS_LABELS[animal.status]}</span>
      <button class="speak-btn" id="card-speak">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
        <span class="speak-label">Écouter</span>
      </button>
      <p class="description">${animal.description}</p>
      <div class="facts">
        <h3>💡 Le saviez-vous ?</h3>
        <ul>${animal.facts.map(f => `<li>${f}</li>`).join("")}</ul>
      </div>
      <a class="wiki-link" href="https://fr.wikipedia.org/wiki/${encodeURIComponent(animal.wiki)}" target="_blank" rel="noopener">📖 Lire sur Wikipédia →</a>
    </div>
  `;
  document.getElementById("sidebar").classList.remove("hidden");

  const speakBtn = document.getElementById("card-speak");
  const label = speakBtn.querySelector(".speak-label");
  const text = buildAnimalSpeechText(animal);

  function startSpeaking() {
    speak(text, {
      onstart: () => { speakBtn.classList.add("speaking"); label.textContent = "Stopper"; },
      onend: () => { speakBtn.classList.remove("speaking"); label.textContent = "Écouter"; }
    });
  }

  speakBtn.addEventListener("click", () => {
    if (speakBtn.classList.contains("speaking")) {
      stopSpeak();
      speakBtn.classList.remove("speaking");
      label.textContent = "Écouter";
    } else {
      startSpeaking();
    }
  });

  if (voiceEnabled) startSpeaking();
}

function setupFilters() {
  const filterBtn = document.getElementById("filter-btn");
  const popover = document.getElementById("filter-popover");
  const badge = document.getElementById("filter-badge");

  filterBtn.addEventListener("click", e => {
    e.stopPropagation();
    const isHidden = popover.classList.toggle("hidden");
    filterBtn.setAttribute("aria-expanded", String(!isHidden));
  });

  document.addEventListener("click", e => {
    if (!popover.contains(e.target) && e.target !== filterBtn) {
      popover.classList.add("hidden");
      filterBtn.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelectorAll("#filter-popover .filter").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#filter-popover .filter").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.habitat;
      refreshGlobe();
      popover.classList.add("hidden");
      filterBtn.setAttribute("aria-expanded", "false");

      if (currentFilter === "all") {
        badge.classList.add("hidden");
      } else {
        badge.textContent = btn.textContent.trim();
        badge.classList.remove("hidden");
      }
    });
  });
}

function setupSidebar() {
  document.getElementById("close-sidebar").addEventListener("click", () => {
    document.getElementById("sidebar").classList.add("hidden");
    stopSpeak();
  });
}

function setupQuiz() {
  document.getElementById("quiz-btn").addEventListener("click", startQuiz);
  document.getElementById("close-quiz").addEventListener("click", () => {
    document.getElementById("quiz-modal").classList.add("hidden");
    stopSpeak();
  });
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateQuestions() {
  const questions = [];
  const pool = shuffle(animals).slice(0, 10);

  pool.forEach(animal => {
    const type = Math.floor(Math.random() * 4);
    const wrongs = shuffle(animals.filter(a => a.id !== animal.id)).slice(0, 3);

    let question, correct, options;

    if (type === 0) {
      question = `Quel est le nom scientifique du ${animal.name} ?`;
      correct = animal.scientific;
      options = shuffle([correct, ...wrongs.map(w => w.scientific)]);
    } else if (type === 1) {
      question = `Dans quel habitat vit principalement le ${animal.name} ?`;
      const habitats = ["terre", "mer", "eau-douce", "air"];
      correct = `${HABITAT_EMOJI[animal.habitat]} ${animal.habitat}`;
      options = shuffle(habitats.map(h => `${HABITAT_EMOJI[h]} ${h}`));
    } else if (type === 2) {
      question = `Dans quelle région trouve-t-on le ${animal.name} ?`;
      correct = animal.region;
      options = shuffle([correct, ...wrongs.map(w => w.region)]);
    } else {
      const fact = animal.facts[Math.floor(Math.random() * animal.facts.length)];
      question = `Quel animal est associé à ce fait : « ${fact} » ?`;
      correct = animal.name;
      options = shuffle([correct, ...wrongs.map(w => w.name)]);
    }

    questions.push({ question, correct, options });
  });

  return questions;
}

function buildQuestionSpeechText(q) {
  return `${q.question} Choix possibles : ${q.options.join(". ")}.`;
}

function startQuiz() {
  stopSpeak();
  const questions = generateQuestions();
  let currentIdx = 0;
  let score = 0;

  document.getElementById("quiz-modal").classList.remove("hidden");

  function renderQuestion() {
    if (currentIdx >= questions.length) {
      renderResult();
      return;
    }
    const q = questions[currentIdx];
    document.getElementById("quiz-body").innerHTML = `
      <div class="quiz-progress">Question ${currentIdx + 1} / ${questions.length} — Score : ${score}</div>
      <div class="quiz-question">
        <div class="quiz-question-row">
          <h3>${q.question}</h3>
          <button class="quiz-speak" title="Écouter la question" aria-label="Écouter la question">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
          </button>
        </div>
        <div class="quiz-options">
          ${q.options.map((opt, i) => `<button class="quiz-option" data-idx="${i}">${opt}</button>`).join("")}
        </div>
      </div>
    `;

    const speakBtn = document.querySelector(".quiz-speak");
    const speechText = buildQuestionSpeechText(q);

    function speakQuestion() {
      speak(speechText, {
        onstart: () => speakBtn.classList.add("speaking"),
        onend: () => speakBtn.classList.remove("speaking")
      });
    }

    speakBtn.addEventListener("click", () => {
      if (speakBtn.classList.contains("speaking")) {
        stopSpeak();
        speakBtn.classList.remove("speaking");
      } else {
        speakQuestion();
      }
    });

    if (voiceEnabled) speakQuestion();

    document.querySelectorAll(".quiz-option").forEach(btn => {
      btn.addEventListener("click", () => {
        const chosen = btn.textContent;
        document.querySelectorAll(".quiz-option").forEach(b => {
          b.disabled = true;
          if (b.textContent === q.correct) b.classList.add("correct");
          else if (b === btn) b.classList.add("wrong");
        });
        const isCorrect = chosen === q.correct;
        if (isCorrect) score++;

        if (voiceEnabled) {
          const feedback = isCorrect
            ? "Bravo, bonne réponse !"
            : `Raté. La bonne réponse était : ${q.correct}.`;
          speak(feedback);
        }

        setTimeout(() => {
          currentIdx++;
          renderQuestion();
        }, isCorrect ? 1500 : 2800);
      });
    });
  }

  function renderResult() {
    stopSpeak();
    const pct = Math.round((score / questions.length) * 100);
    let emoji = "🌱";
    let message = "Continue à explorer les animaux !";
    if (pct >= 80) { emoji = "🏆"; message = "Bravo, tu es un expert des animaux !"; }
    else if (pct >= 60) { emoji = "🎉"; message = "Très bien joué !"; }
    else if (pct >= 40) { emoji = "👍"; message = "Pas mal, continue comme ça !"; }
    document.getElementById("quiz-body").innerHTML = `
      <div class="quiz-result">
        <div style="font-size:4rem;">${emoji}</div>
        <h2>Quizz terminé !</h2>
        <div class="quiz-score">${score} / ${questions.length}</div>
        <p>${pct}% de bonnes réponses</p>
        <button class="quiz-restart">🔁 Rejouer</button>
      </div>
    `;
    document.querySelector(".quiz-restart").addEventListener("click", startQuiz);

    if (voiceEnabled) {
      speak(`Quizz terminé. Tu as obtenu ${score} sur ${questions.length}. ${message}`);
    }
  }

  renderQuestion();
}

init();

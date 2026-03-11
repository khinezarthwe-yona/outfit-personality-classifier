/* global tmImage */

const DOM = {
  btnFemale: document.getElementById("btnFemale"),
  btnMale: document.getElementById("btnMale"),
  btnStop: document.getElementById("btnStop"),
  status: document.getElementById("status"),
  webcam: document.getElementById("webcam"),
  canvas: document.getElementById("canvas"),
  predLabel: document.getElementById("predLabel"),
  predConf: document.getElementById("predConf"),
  probsList: document.getElementById("probsList"),
  personalityText: document.getElementById("personalityText"),
};

let model = null;
let maxPredictions = 0;
let currentGender = null;
let stream = null;
let animFrame = null;
let isRunning = false;

// Confidence threshold
const TOP1_THRESHOLD = 0.35;

// Personality mapping (for your four classes)
const personalityMap = {
  female: {
    unique: "You’re bold, artistic, and independent 🎨",
    formal: "You’re elegant, confident, and thoughtful 💼",
    colorful: "You’re optimistic, expressive, and creative 🌈",
    casual: "You’re calm, friendly, and authentic 🌿",
  },
  male: {
    unique: "You’re stylish, innovative, and trend-aware 🧠",
    formal: "You’re reliable, ambitious, and goal-driven 👔",
    colorful: "You’re fun-loving, outgoing, and energetic 🔥",
    casual: "You’re relaxed, easygoing, and approachable 😎",
  },
};

// ---------------- Event Listeners ----------------
DOM.btnFemale.addEventListener("click", () => startPipeline("female"));
DOM.btnMale.addEventListener("click", () => startPipeline("male"));
DOM.btnStop.addEventListener("click", stopPipeline);

// ---------------- Core Functions ----------------
async function startPipeline(gender) {
  try {
    disableButtons(true);
    DOM.status.textContent = `Loading ${gender} model…`;

    // Stop any existing model first
    await stopPipeline();

    // Load model from folder
    const baseURL = `./${gender}/`;
    model = await tmImage.load(`${baseURL}model.json`, `${baseURL}metadata.json`);
    maxPredictions = model.getTotalClasses();
    currentGender = gender;

    DOM.status.textContent = "Starting camera…";
    await startCamera();

    DOM.status.textContent = `Running live predictions (${gender})…`;
    isRunning = true;
    DOM.btnStop.disabled = false;

    loop();
  } catch (err) {
    console.error(err);
    DOM.status.textContent = `Error: ${err?.message || String(err)}`;
  } finally {
    disableButtons(false);
  }
}

function disableButtons(loading) {
  DOM.btnFemale.disabled = loading;
  DOM.btnMale.disabled = loading;
}

async function startCamera() {
  await stopCamera();

  const constraints = {
    video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  };

  stream = await navigator.mediaDevices.getUserMedia(constraints);
  DOM.webcam.srcObject = stream;

  await new Promise((res) => {
    if (DOM.webcam.readyState >= 2) return res();
    DOM.webcam.onloadedmetadata = () => res();
  });

  DOM.canvas.width = DOM.webcam.videoWidth;
  DOM.canvas.height = DOM.webcam.videoHeight;
}

async function stopCamera() {
  if (animFrame) cancelAnimationFrame(animFrame);
  animFrame = null;
  isRunning = false;

  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  DOM.btnStop.disabled = true;
}

async function stopPipeline() {
  await stopCamera();
  model = null;
  maxPredictions = 0;
  currentGender = null;
  DOM.predLabel.textContent = "—";
  DOM.predConf.textContent = "—";
  DOM.personalityText.textContent = "—";
  DOM.probsList.innerHTML = "";
  DOM.status.textContent = "Pick a model to start.";
}

async function loop() {
  if (!isRunning || !model) return;
  await predict();
  animFrame = requestAnimationFrame(loop);
}

async function predict() {
  if (!model || !DOM.webcam || DOM.webcam.readyState < 2) return;

  const preds = await model.predict(DOM.webcam);
  preds.sort((a, b) => b.probability - a.probability);

  const top = preds[0];
  const confPct = (top.probability * 100).toFixed(1) + "%";
  const label = top.probability >= TOP1_THRESHOLD ? top.className : "Unsure";

  DOM.predLabel.textContent = label;
  DOM.predConf.textContent =
    top.probability >= TOP1_THRESHOLD
      ? `Confidence: ${confPct}`
      : `Low confidence (${confPct}) — move closer or brighten lighting`;

  const personality =
    personalityMap[currentGender]?.[top.className] || "—";

  DOM.personalityText.textContent =
    top.probability >= TOP1_THRESHOLD
      ? personality
      : "I need a clearer view to guess your vibe.";

  renderProbabilities(preds);
}

function renderProbabilities(preds) {
  DOM.probsList.innerHTML = "";
  preds.forEach((p) => {
    const row = document.createElement("div");
    row.className = "prob-row";

    const name = document.createElement("div");
    name.textContent = p.className;

    const barWrap = document.createElement("div");
    barWrap.className = "prob-bar";
    const fill = document.createElement("span");
    fill.style.transform = `scaleX(${p.probability})`;
    barWrap.appendChild(fill);

    const pct = document.createElement("div");
    pct.textContent = (p.probability * 100).toFixed(1) + "%";

    row.appendChild(name);
    row.appendChild(barWrap);
    row.appendChild(pct);
    DOM.probsList.appendChild(row);
  });
}

// Helpful message if permission denied
window.addEventListener("error", (e) => {
  const msg = String(e?.message || "").toLowerCase();
  if (msg.includes("permission") || msg.includes("not allowed")) {
    DOM.status.textContent =
      "Camera permission blocked. Please allow camera access and reload.";
  }
});

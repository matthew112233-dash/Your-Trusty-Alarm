const storageKey = "your-trusty-alarm-alarms";
const builtInRingtones = [
  {
    id: "soft-chime",
    name: "Soft chime",
    waveform: "sine",
    gap: 0.1,
    notes: [{ frequency: 659, duration: 0.3 }, { frequency: 784, duration: 0.3 }, { frequency: 988, duration: 0.6 }, { frequency: 784, duration: 0.3 }]
  },
  {
    id: "double-beep",
    name: "Double beep",
    waveform: "square",
    gap: 0.18,
    notes: [{ frequency: 880, duration: 0.14 }, { frequency: 880, duration: 0.14 }, { frequency: 660, duration: 0.34 }, { frequency: 880, duration: 0.14 }]
  },
  {
    id: "rising-steps",
    name: "Rising steps",
    waveform: "triangle",
    gap: 0.06,
    notes: [{ frequency: 392, duration: 0.16 }, { frequency: 440, duration: 0.16 }, { frequency: 523, duration: 0.16 }, { frequency: 659, duration: 0.16 }, { frequency: 784, duration: 0.16 }, { frequency: 988, duration: 0.32 }]
  },
  {
    id: "low-pulse",
    name: "Low pulse",
    waveform: "sine",
    gap: 0.22,
    notes: [{ frequency: 220, duration: 0.38 }, { frequency: 277, duration: 0.38 }, { frequency: 330, duration: 0.38 }]
  },
  {
    id: "buzzy-rhythm",
    name: "Buzzy rhythm",
    waveform: "sawtooth",
    gap: 0.1,
    notes: [{ frequency: 196, duration: 0.12 }, { frequency: 294, duration: 0.12 }, { frequency: 196, duration: 0.12 }, { frequency: 392, duration: 0.24 }]
  }
];
const form = document.querySelector("#alarm-form");
const nameInput = document.querySelector("#alarm-name");
const dueInput = document.querySelector("#alarm-due");
const clock = document.querySelector("#clock");
const currentDate = document.querySelector("#current-date");
const alarmList = document.querySelector("#alarm-list");
const emptyMessage = document.querySelector("#empty-message");
const appStatus = document.querySelector("#app-status");
const alarmAlert = document.querySelector("#alarm-alert");
const recordButton = document.querySelector("#record-button");
const stopButton = document.querySelector("#stop-button");
const saveRingtoneButton = document.querySelector("#save-ringtone-button");
const customRingtoneNameInput = document.querySelector("#custom-ringtone-name");
const ringtonePreview = document.querySelector("#ringtone-preview");
const ringtoneStatus = document.querySelector("#ringtone-status");
const customRingtoneList = document.querySelector("#custom-ringtone-list");
const customRingtoneEmpty = document.querySelector("#custom-ringtone-empty");
const customRingtoneChoices = document.querySelector("#custom-ringtone-choices");
const ringtonePicker = document.querySelector(".ringtone-picker");
const firstAlarmNote = document.querySelector("#first-alarm-note");
const ringtoneDatabasePromise = openRingtoneDatabase();
let alarms = loadAlarms();
let recorder = null;
let recordingStream = null;
let recordingFailed = false;
let savedRingtones = [];
let pendingRingtone = null;
let ringtoneReady = false;
const builtInRingtoneUrls = new Map();
const customRingtoneUrls = new Map();

function openRingtoneDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Local audio storage is not available in this browser."));
      return;
    }

    const request = indexedDB.open("your-trusty-alarm-audio", 2);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      const store = database.objectStoreNames.contains("ringtones")
        ? request.transaction.objectStore("ringtones")
        : database.createObjectStore("ringtones");

      if (event.oldVersion === 1) {
        const legacyRequest = store.get("custom");
        legacyRequest.onsuccess = () => {
          const blob = legacyRequest.result;
          if (blob && typeof blob.size === "number" && blob.size > 0) {
            store.put({
              id: "custom-legacy",
              name: "My custom recording",
              createdAt: 0,
              blob
            }, "custom-legacy");
            store.delete("custom");
          }
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local audio storage."));
    request.onblocked = () => reject(new Error("Close other alarm tabs before updating ringtone storage."));
  });
}

function storeRingtone(ringtone) {
  return ringtoneDatabasePromise.then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("ringtones", "readwrite");
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Could not save the ringtone."));
    transaction.onabort = () => reject(transaction.error || new Error("Saving the ringtone was stopped."));
    transaction.objectStore("ringtones").put(ringtone, ringtone.id);
  }));
}

function readRingtones() {
  return ringtoneDatabasePromise.then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("ringtones", "readonly");
    const request = transaction.objectStore("ringtones").getAll();
    request.onsuccess = () => {
      const records = request.result || [];
      const validRingtones = records
        .filter((ringtone) =>
          ringtone &&
          typeof ringtone.id === "string" &&
          typeof ringtone.name === "string" &&
          ringtone.blob &&
          typeof ringtone.blob.size === "number" &&
          ringtone.blob.size > 0
        )
        .map((ringtone) => ({
          ...ringtone,
          createdAt: Number.isFinite(ringtone.createdAt) ? ringtone.createdAt : 0
        }));
      resolve(validRingtones.sort((first, second) => first.createdAt - second.createdAt));
    };
    request.onerror = () => reject(request.error || new Error("Could not read the saved ringtone."));
    transaction.onabort = () => reject(transaction.error || new Error("Reading the saved ringtone was stopped."));
  }));
}

function showRingtoneStatus(message) {
  ringtoneStatus.textContent = message;
}

function makeRingtoneBlob(ringtone) {
  const sampleRate = 16000;
  const sampleCount = sampleRate * 5;
  const dataSize = sampleCount * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index++) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);

  const cycleDuration = ringtone.notes.reduce((duration, note) => duration + note.duration + ringtone.gap, 0);
  for (let sample = 0; sample < sampleCount; sample++) {
    const time = sample / sampleRate;
    let remaining = time % cycleDuration;
    let activeNote = null;
    let noteTime = 0;

    for (const note of ringtone.notes) {
      if (remaining < note.duration) {
        activeNote = note;
        noteTime = remaining;
        break;
      }
      if (remaining < note.duration + ringtone.gap) break;
      remaining -= note.duration + ringtone.gap;
    }

    let value = 0;
    if (activeNote) {
      const phase = 2 * Math.PI * activeNote.frequency * noteTime;
      const sine = Math.sin(phase);
      if (ringtone.waveform === "square") value = sine >= 0 ? 1 : -1;
      else if (ringtone.waveform === "triangle") value = (2 / Math.PI) * Math.asin(sine);
      else if (ringtone.waveform === "sawtooth") {
        const cycle = phase / (2 * Math.PI);
        value = 2 * (cycle - Math.floor(cycle + 0.5));
      } else value = sine;

      const fadeIn = Math.min(1, noteTime / 0.01);
      const fadeOut = Math.min(1, (activeNote.duration - noteTime) / 0.03, (5 - time) / 0.02);
      value *= Math.max(0, Math.min(fadeIn, fadeOut)) * 0.2;
    }

    view.setInt16(44 + sample * 2, Math.round(value * 32767), true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function getBuiltInRingtoneUrl(id) {
  if (!builtInRingtoneUrls.has(id)) {
    const ringtone = builtInRingtones.find((item) => item.id === id);
    if (!ringtone) throw new Error("Unknown ringtone.");
    builtInRingtoneUrls.set(id, URL.createObjectURL(makeRingtoneBlob(ringtone)));
  }
  return builtInRingtoneUrls.get(id);
}

function getRingtoneName(id) {
  const customRingtone = savedRingtones.find((ringtone) => ringtone.id === id) ||
    (pendingRingtone?.id === id ? pendingRingtone : null);
  if (customRingtone) return customRingtone.name;
  return builtInRingtones.find((ringtone) => ringtone.id === id)?.name || "Soft chime";
}

function getCustomRingtoneUrl(ringtone) {
  if (!customRingtoneUrls.has(ringtone.id)) {
    customRingtoneUrls.set(ringtone.id, URL.createObjectURL(ringtone.blob));
  }
  return customRingtoneUrls.get(ringtone.id);
}

function setRingtonePreview(ringtone) {
  ringtonePreview.src = getCustomRingtoneUrl(ringtone);
  ringtonePreview.hidden = false;
}

async function playRingtone(id, isAlarm = false) {
  try {
    const customRingtone = savedRingtones.find((ringtone) => ringtone.id === id) ||
      (pendingRingtone?.id === id ? pendingRingtone : null);
    if (customRingtone) {
      ringtonePreview.src = getCustomRingtoneUrl(customRingtone);
    } else {
      ringtonePreview.src = getBuiltInRingtoneUrl(id);
    }

    ringtonePreview.hidden = false;
    ringtonePreview.currentTime = 0;
    if (!isAlarm) {
      await ringtonePreview.play();
      return true;
    }

    await new Promise((resolve, reject) => {
      const finish = () => {
        ringtonePreview.removeEventListener("ended", finish);
        ringtonePreview.removeEventListener("pause", finish);
        ringtonePreview.removeEventListener("abort", finish);
        ringtonePreview.removeEventListener("error", fail);
        resolve();
      };
      const fail = (error) => {
        ringtonePreview.removeEventListener("ended", finish);
        ringtonePreview.removeEventListener("pause", finish);
        ringtonePreview.removeEventListener("abort", finish);
        ringtonePreview.removeEventListener("error", fail);
        reject(error);
      };

      ringtonePreview.addEventListener("ended", finish, { once: true });
      ringtonePreview.addEventListener("pause", finish, { once: true });
      ringtonePreview.addEventListener("abort", finish, { once: true });
      ringtonePreview.addEventListener("error", fail, { once: true });

      try {
        const playback = ringtonePreview.play();
        playback?.catch(fail);
      } catch (error) {
        fail(error);
      }
    });
    return true;
  } catch (error) {
    showRingtoneStatus(isAlarm
      ? "An alarm is due, but its ringtone could not start automatically. Press Play to hear it."
      : "This ringtone could not be played by your browser.");
    return false;
  }
}

async function loadSavedRingtones() {
  try {
    savedRingtones = await readRingtones();
    if (savedRingtones.length > 0) {
      showRingtoneStatus(`${savedRingtones.length} custom ringtone${savedRingtones.length === 1 ? "" : "s"} saved on this device.`);
    } else {
      showRingtoneStatus("No custom ringtones saved yet.");
    }
  } catch (error) {
    showRingtoneStatus("Could not load saved ringtones from this device.");
  } finally {
    renderCustomRingtones();
    renderRingtoneChoices();
    updateLegacyRingtoneChoices();
    ringtoneReady = true;
    checkAlarms();
  }
}

async function startRingtoneRecording() {
  if (pendingRingtone) return;

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    showRingtoneStatus("Recording needs microphone support and a secure page, such as HTTPS or localhost.");
    return;
  }

  recordButton.disabled = true;
  showRingtoneStatus("Waiting for microphone permission...");

  try {
    recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    recorder = new MediaRecorder(recordingStream);
    recordingFailed = false;
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener("error", () => {
      recordingFailed = true;
      showRingtoneStatus("Recording stopped because of a microphone error.");
    });
    recorder.addEventListener("stop", async () => {
      recordingStream.getTracks().forEach((track) => track.stop());
      recordingStream = null;
      recordButton.disabled = false;
      recordButton.hidden = false;
      stopButton.disabled = false;
      stopButton.hidden = true;

      if (recordingFailed) return;

      const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || "" });
      if (blob.size === 0) {
        recordButton.disabled = false;
        showRingtoneStatus("No sound was recorded. Try recording again.");
        return;
      }

      pendingRingtone = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: "",
        createdAt: Date.now(),
        blob
      };
      setRingtonePreview(pendingRingtone);
      saveRingtoneButton.disabled = false;
      recordButton.disabled = true;
      showRingtoneStatus("Recording ready. Give it a name, then press Save.");
    });
    recorder.start();
    recordButton.hidden = true;
    stopButton.hidden = false;
    showRingtoneStatus("Recording... Press Stop recording when you are done.");
  } catch (error) {
    if (recordingStream) {
      recordingStream.getTracks().forEach((track) => track.stop());
      recordingStream = null;
    }
    recordButton.disabled = false;
    showRingtoneStatus("Could not start recording. Allow microphone access and try again.");
  }
}

function showStatus(message) {
  appStatus.textContent = message;
}

function renderCustomRingtones() {
  customRingtoneList.replaceChildren();

  const sortedRingtones = [...savedRingtones].sort((first, second) => second.createdAt - first.createdAt);
  for (const ringtone of sortedRingtones) {
    const item = document.createElement("li");
    item.className = "custom-ringtone-item";

    const name = document.createElement("span");
    name.textContent = ringtone.name;
    const previewButton = document.createElement("button");
    previewButton.type = "button";
    previewButton.textContent = "Preview";
    previewButton.addEventListener("click", () => playRingtone(ringtone.id));

    item.append(name, previewButton);
    customRingtoneList.append(item);
  }

  customRingtoneEmpty.hidden = savedRingtones.length > 0;
}

function renderRingtoneChoices() {
  customRingtoneChoices.replaceChildren();

  for (const ringtone of savedRingtones) {
    const option = document.createElement("div");
    option.className = "tone-option";

    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "ringtone";
    radio.value = ringtone.id;
    radio.required = true;
    const name = document.createElement("span");
    name.textContent = ringtone.name;
    label.append(radio, name);

    const previewButton = document.createElement("button");
    previewButton.type = "button";
    previewButton.textContent = "Preview";
    previewButton.addEventListener("click", () => playRingtone(ringtone.id));

    option.append(label, previewButton);
    customRingtoneChoices.append(option);
  }

  customRingtoneChoices.hidden = savedRingtones.length === 0;
}

async function savePendingRingtone() {
  const name = customRingtoneNameInput.value.trim();
  if (!pendingRingtone || !name) {
    showRingtoneStatus("Enter a name for your recording before saving it.");
    return;
  }

  const ringtone = { ...pendingRingtone, name, createdAt: Date.now() };
  saveRingtoneButton.disabled = true;
  showRingtoneStatus("Saving your ringtone on this device...");

  try {
    await storeRingtone(ringtone);
    savedRingtones.push(ringtone);
    pendingRingtone = null;
    customRingtoneNameInput.value = "";
    recordButton.disabled = false;
    renderCustomRingtones();
    renderRingtoneChoices();
    showRingtoneStatus(`Saved "${name}". You can choose it for an alarm.`);
  } catch (error) {
    saveRingtoneButton.disabled = false;
    showRingtoneStatus("Could not save this ringtone. Your browser's local storage may be full.");
  }
}

function loadAlarms() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return [];

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Saved alarms are not a list.");

    const validAlarms = parsed.filter((alarm) =>
      alarm &&
      typeof alarm.id === "string" &&
      typeof alarm.name === "string" &&
      typeof alarm.dueAt === "string" &&
      Number.isFinite(Date.parse(alarm.dueAt))
    );

    if (validAlarms.length !== parsed.length) {
      showStatus("Some saved alarms could not be loaded.");
    }
    return validAlarms;
  } catch (error) {
    showStatus("Saved alarms could not be loaded on this device.");
    return [];
  }
}

function saveAlarms() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(alarms));
    return true;
  } catch (error) {
    showStatus("Alarms could not be saved on this device.");
    return false;
  }
}

function updateLegacyRingtoneChoices() {
  let changed = false;
  for (const alarm of alarms) {
    const isBuiltIn = builtInRingtones.some((ringtone) => ringtone.id === alarm.ringtone);
    if (isBuiltIn) continue;

    const savedCustom = savedRingtones.find((ringtone) => ringtone.id === alarm.ringtone);
    if (savedCustom) continue;

    const legacyCustom = !alarm.ringtone || alarm.ringtone === "custom"
      ? savedRingtones.find((ringtone) => ringtone.id === "custom-legacy") || savedRingtones[0]
      : null;
    const nextRingtone = legacyCustom?.id || "soft-chime";
    if (alarm.ringtone !== nextRingtone) {
      alarm.ringtone = nextRingtone;
      changed = true;
    }
  }

  if (changed) saveAlarms();
  renderAlarms();
}

function sortAlarms() {
  alarms.sort((first, second) => Date.parse(first.dueAt) - Date.parse(second.dueAt));
}

function renderAlarms() {
  sortAlarms();
  alarmList.replaceChildren();

  for (const alarm of alarms) {
    const item = document.createElement("li");
    item.className = "alarm-item";

    const details = document.createElement("div");
    const name = document.createElement("span");
    name.className = "alarm-name";
    name.textContent = alarm.name;

    const date = document.createElement("time");
    date.className = "alarm-date";
    date.dateTime = alarm.dueAt;
    date.textContent = new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(alarm.dueAt));

    details.append(name, date);
    const ringtone = document.createElement("span");
    ringtone.className = "alarm-ringtone";
    ringtone.textContent = `Ringtone: ${getRingtoneName(alarm.ringtone)}`;
    details.append(ringtone);
    item.append(details);

    if (alarm.fired) {
      const fired = document.createElement("span");
      fired.className = "alarm-fired";
      fired.textContent = "Alarm sounded";
      item.append(fired);
    }

    alarmList.append(item);
  }

  const hasAlarms = alarms.length > 0;
  emptyMessage.hidden = hasAlarms;
  ringtonePicker.hidden = !hasAlarms;
  firstAlarmNote.hidden = hasAlarms;
}

function updateClock() {
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit"
  }).format(now);
  currentDate.dateTime = now.toISOString();
  currentDate.textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric"
  }).format(now);
}

async function requestNotificationPermission() {
  if (!("Notification" in window) || Notification.permission !== "default") return;

  try {
    await Notification.requestPermission();
  } catch (error) {
    showStatus("Notifications are unavailable. Keep this page open to see alarms when they are due.");
  }
}

async function checkAlarms() {
  if (!ringtoneReady) return;

  const now = Date.now();
  const dueAlarms = alarms.filter((alarm) => !alarm.fired && Date.parse(alarm.dueAt) <= now);
  if (dueAlarms.length === 0) return;

  for (const alarm of dueAlarms) {
    alarm.fired = true;
  }

  const names = dueAlarms.map((alarm) => alarm.name).join(", ");
  let notified = false;

  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification("Your Trusty Alarm", { body: `Alarm due: ${names}` });
      notified = true;
    } catch (error) {
      showStatus("A notification could not be shown. Keep this page open to see alarms when they are due.");
    }
  }

  if (!notified) {
    alarmAlert.textContent = `Alarm due: ${names}`;
    alarmAlert.hidden = false;
  }

  saveAlarms();
  renderAlarms();
  for (const alarm of dueAlarms) {
    await playRingtone(alarm.ringtone, true);
  }
}

recordButton.addEventListener("click", startRingtoneRecording);
saveRingtoneButton.addEventListener("click", savePendingRingtone);
document.querySelectorAll("[data-preview-ringtone]").forEach((button) => {
  button.addEventListener("click", () => playRingtone(button.dataset.previewRingtone));
});
stopButton.addEventListener("click", () => {
  if (!recorder || recorder.state !== "recording") return;
  stopButton.disabled = true;
  showRingtoneStatus("Saving your recording...");
  recorder.stop();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = nameInput.value.trim();
  const dueAt = new Date(dueInput.value);
  const ringtoneInput = form.querySelector('input[name="ringtone"]:checked');
  const ringtoneIsBuiltIn = builtInRingtones.some((ringtone) => ringtone.id === ringtoneInput?.value);
  const ringtoneIsSavedCustom = savedRingtones.some((ringtone) => ringtone.id === ringtoneInput?.value);
  if (!name || !dueInput.value || !Number.isFinite(dueAt.getTime())) {
    showStatus("Enter an alarm name and a valid due date and time.");
    return;
  }
  if (!ringtoneInput || (!ringtoneIsBuiltIn && !ringtoneIsSavedCustom)) {
    showStatus("Choose one available ringtone for this alarm.");
    return;
  }

  alarms.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    dueAt: dueAt.toISOString(),
    ringtone: ringtoneInput.value,
    fired: false
  });

  if (saveAlarms()) showStatus("Alarm saved on this device.");
  renderAlarms();
  form.reset();
  await requestNotificationPermission();
  checkAlarms();
});

loadSavedRingtones();
renderAlarms();
updateClock();
checkAlarms();
setInterval(() => {
  updateClock();
  checkAlarms();
}, 1000);

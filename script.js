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
const importantRingtone = {
  id: "important-alarm",
  name: "Urgent buzzer",
  waveform: "sawtooth",
  gap: 0.04,
  volume: 0.32,
  notes: [
    { frequency: 740, duration: 0.2 },
    { frequency: 1047, duration: 0.2 },
    { frequency: 880, duration: 0.2 },
    { frequency: 1175, duration: 0.2 }
  ]
};
const form = document.querySelector("#alarm-form");
const nameInput = document.querySelector("#alarm-name");
const dueInput = document.querySelector("#alarm-due");
const importantRingtoneChoice = document.querySelector("#important-ringtone-choice");
const clock = document.querySelector("#clock");
const currentDate = document.querySelector("#current-date");
const alarmList = document.querySelector("#alarm-list");
const emptyMessage = document.querySelector("#empty-message");
const appStatus = document.querySelector("#app-status");
const alarmAlert = document.querySelector("#alarm-alert");
const alarmAlertMessage = document.querySelector("#alarm-alert-message");
const stopAlarmButton = document.querySelector("#stop-alarm-button");
const recordButton = document.querySelector("#record-button");
const stopButton = document.querySelector("#stop-button");
const saveRingtoneButton = document.querySelector("#save-ringtone-button");
const customRingtoneFileInput = document.querySelector("#custom-ringtone-file");
const customRingtoneNameInput = document.querySelector("#custom-ringtone-name");
const ringtonePreview = document.querySelector("#ringtone-preview");
const importantAlarmAudio = document.querySelector("#important-alarm-audio");
const ringtoneStatus = document.querySelector("#ringtone-status");
const customRingtoneChoices = document.querySelector("#custom-ringtone-choices");
const customRingtoneEmpty = document.querySelector("#custom-ringtone-empty");
const ringtonePicker = document.querySelector(".ringtone-picker");
const firstAlarmNote = document.querySelector("#first-alarm-note");
const ringtoneDatabasePromise = openRingtoneDatabase();
let alarms = loadAlarms();
let recorder = null;
let recordingStream = null;
let recordingFailed = false;
let allRingtones = [];
let savedRingtones = [];
let pendingRingtone = null;
let ringtoneReady = false;
let importantAlarmLoopActive = false;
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

function removeRingtoneFromStorage(id) {
  return ringtoneDatabasePromise.then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("ringtones", "readwrite");
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Could not delete the ringtone."));
    transaction.onabort = () => reject(transaction.error || new Error("Deleting the ringtone was stopped."));
    transaction.objectStore("ringtones").delete(id);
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
      value *= Math.max(0, Math.min(fadeIn, fadeOut)) * (ringtone.volume ?? 0.2);
    }

    view.setInt16(44 + sample * 2, Math.round(value * 32767), true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function getBuiltInRingtoneUrl(id) {
  if (!builtInRingtoneUrls.has(id)) {
    const ringtone = id === importantRingtone.id
      ? importantRingtone
      : builtInRingtones.find((item) => item.id === id);
    if (!ringtone) throw new Error("Unknown ringtone.");
    builtInRingtoneUrls.set(id, URL.createObjectURL(makeRingtoneBlob(ringtone)));
  }
  return builtInRingtoneUrls.get(id);
}

function getRingtoneName(id) {
  if (id === importantRingtone.id) return importantRingtone.name;
  const customRingtone = allRingtones.find((ringtone) => ringtone.id === id) ||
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

function replacePendingRingtone(ringtone) {
  if (pendingRingtone) {
    const previousUrl = customRingtoneUrls.get(pendingRingtone.id);
    if (previousUrl) {
      URL.revokeObjectURL(previousUrl);
      customRingtoneUrls.delete(pendingRingtone.id);
    }
  }

  pendingRingtone = ringtone;
  setRingtonePreview(ringtone);
  saveRingtoneButton.disabled = false;
  recordButton.disabled = true;
}

async function playRingtone(id, isAlarm = false) {
  if (!isAlarm && importantAlarmLoopActive) {
    showStatus("Stop the important alarm before previewing another ringtone.");
    return false;
  }

  const player = isAlarm && id === importantRingtone.id ? importantAlarmAudio : ringtonePreview;
  try {
    const customRingtone = allRingtones.find((ringtone) => ringtone.id === id) ||
      (pendingRingtone?.id === id ? pendingRingtone : null);
    if (customRingtone) {
      player.src = getCustomRingtoneUrl(customRingtone);
    } else {
      player.src = getBuiltInRingtoneUrl(id);
    }

    if (player === ringtonePreview) {
      ringtonePreview.hidden = false;
      ringtonePreview.controls = !isAlarm;
    }
    player.loop = isAlarm && id === importantRingtone.id;
    player.currentTime = 0;
    if (!isAlarm) {
      await player.play();
      return true;
    }

    await new Promise((resolve, reject) => {
      const finish = () => {
        player.removeEventListener("ended", finish);
        player.removeEventListener("pause", finish);
        player.removeEventListener("abort", finish);
        player.removeEventListener("error", fail);
        resolve();
      };
      const fail = (error) => {
        player.removeEventListener("ended", finish);
        player.removeEventListener("pause", finish);
        player.removeEventListener("abort", finish);
        player.removeEventListener("error", fail);
        reject(error);
      };

      player.addEventListener("ended", finish, { once: true });
      player.addEventListener("pause", finish, { once: true });
      player.addEventListener("abort", finish, { once: true });
      player.addEventListener("error", fail, { once: true });

      try {
        const playback = player.play();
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
  } finally {
    if (isAlarm) {
      if (player === ringtonePreview) ringtonePreview.controls = true;
      player.loop = false;
    }
  }
}

async function loadSavedRingtones() {
  let storageLoaded = false;
  try {
    allRingtones = await readRingtones();
    savedRingtones = allRingtones.filter((ringtone) => !ringtone.deleted);
    storageLoaded = true;
    if (savedRingtones.length > 0) {
      showRingtoneStatus(`${savedRingtones.length} custom ringtone${savedRingtones.length === 1 ? "" : "s"} saved on this device.`);
    } else {
      showRingtoneStatus("No custom ringtones saved yet.");
    }
  } catch (error) {
    showRingtoneStatus("Could not load saved ringtones from this device.");
  } finally {
    renderRingtoneChoices();
    if (storageLoaded) updateLegacyRingtoneChoices();
    ringtoneReady = true;
    if (storageLoaded) {
      try {
        await cleanupOrphanedRingtones();
      } catch (error) {
        showStatus("Some deleted ringtone data could not be cleaned up.");
      }
    }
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
      customRingtoneFileInput.disabled = false;

      if (recordingFailed) return;

      const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || "" });
      if (blob.size === 0) {
        recordButton.disabled = false;
        showRingtoneStatus("No sound was recorded. Try recording again.");
        return;
      }

      replacePendingRingtone({
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: "",
        createdAt: Date.now(),
        blob
      });
      showRingtoneStatus("Recording ready. Give it a name, then press Save.");
    });
    recorder.start();
    recordButton.hidden = true;
    stopButton.hidden = false;
    customRingtoneFileInput.disabled = true;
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

function loadRingtoneFile() {
  const file = customRingtoneFileInput.files?.[0];
  if (!file) return;
  if (recorder?.state === "recording") {
    showRingtoneStatus("Stop the recording before choosing an audio file.");
    customRingtoneFileInput.value = "";
    return;
  }
  if ((file.type && !file.type.startsWith("audio/")) || file.size === 0) {
    showRingtoneStatus("Choose a non-empty audio file that your browser can play.");
    customRingtoneFileInput.value = "";
    return;
  }

  const nameFromFile = file.name.replace(/\.[^.]+$/, "").trim();
  replacePendingRingtone({
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: nameFromFile,
    createdAt: Date.now(),
    blob: file
  });
  customRingtoneNameInput.value = nameFromFile.slice(0, customRingtoneNameInput.maxLength);
  showRingtoneStatus("Audio file ready. Preview it, give it a name, then press Save.");
}

function showStatus(message) {
  appStatus.textContent = message;
}

function renderRingtoneChoices() {
  const selectedRingtoneId = form.querySelector('input[name="ringtone"]:checked')?.value;
  customRingtoneChoices.replaceChildren();

  for (const ringtone of savedRingtones) {
    const option = document.createElement("div");
    option.className = "tone-option";

    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "ringtone";
    radio.value = ringtone.id;
    radio.checked = ringtone.id === selectedRingtoneId;
    radio.required = !ringtonePicker.hidden;
    const name = document.createElement("span");
    name.textContent = ringtone.name;
    label.append(radio, name);

    const previewButton = document.createElement("button");
    previewButton.type = "button";
    previewButton.textContent = "Preview";
    previewButton.addEventListener("click", () => playRingtone(ringtone.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteCustomRingtone(ringtone.id));

    const actions = document.createElement("div");
    actions.className = "tone-option-actions";
    actions.append(previewButton, deleteButton);
    option.append(label, actions);
    customRingtoneChoices.append(option);
  }

  customRingtoneEmpty.hidden = savedRingtones.length > 0;
}

function updateRingtonePicker() {
  const dueAt = new Date(dueInput.value);
  const priorityInput = form.querySelector('input[name="priority"]:checked');
  const hasValidAlarmDetails = Boolean(
    nameInput.value.trim() &&
    dueInput.value &&
    Number.isFinite(dueAt.getTime())
  );
  const hasCompleteAlarmDetails = hasValidAlarmDetails && Boolean(priorityInput);
  const isRegular = priorityInput?.value === "regular";
  const isImportant = priorityInput?.value === "important";

  ringtonePicker.hidden = !hasCompleteAlarmDetails || !isRegular;
  importantRingtoneChoice.hidden = !hasCompleteAlarmDetails || !isImportant;
  firstAlarmNote.hidden = hasCompleteAlarmDetails;
  for (const radio of form.querySelectorAll('input[name="ringtone"]')) {
    radio.required = hasCompleteAlarmDetails && isRegular;
  }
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
    allRingtones.push(ringtone);
    savedRingtones.push(ringtone);
    pendingRingtone = null;
    customRingtoneNameInput.value = "";
    customRingtoneFileInput.value = "";
    recordButton.disabled = false;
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
    if (alarm.priority === "important" && alarm.ringtone === importantRingtone.id) continue;
    const isBuiltIn = builtInRingtones.some((ringtone) => ringtone.id === alarm.ringtone);
    if (isBuiltIn) continue;

    const savedCustom = allRingtones.find((ringtone) => ringtone.id === alarm.ringtone);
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
    const priority = document.createElement("span");
    priority.className = alarm.priority === "important"
      ? "alarm-priority alarm-priority-important"
      : "alarm-priority";
    priority.textContent = alarm.priority === "important" ? "Important" : "Regular";
    details.append(priority);

    const ringtone = document.createElement("span");
    ringtone.className = "alarm-ringtone";
    ringtone.textContent = `Ringtone: ${getRingtoneName(alarm.ringtone)}`;
    details.append(ringtone);
    item.append(details);

    const actions = document.createElement("div");
    actions.className = "alarm-actions";
    if (alarm.fired) {
      const fired = document.createElement("span");
      fired.className = "alarm-fired";
      fired.textContent = "Alarm sounded";
      actions.append(fired);
    }

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteAlarm(alarm.id));
    actions.append(deleteButton);
    item.append(actions);
    alarmList.append(item);
  }

  emptyMessage.hidden = alarms.length > 0;
}

function deleteAlarm(id) {
  const alarm = alarms.find((item) => item.id === id);
  if (!alarm || !window.confirm(`Delete the alarm "${alarm.name}"?`)) return;

  const previousAlarms = alarms;
  alarms = alarms.filter((item) => item.id !== id);
  if (!saveAlarms()) {
    alarms = previousAlarms;
    renderAlarms();
    return;
  }

  renderAlarms();
  cleanupOrphanedRingtones().catch(() => {
    showStatus("The alarm was deleted, but old ringtone data could not be cleaned up.");
  });
}

async function deleteCustomRingtone(id) {
  const ringtone = savedRingtones.find((item) => item.id === id);
  if (!ringtone || !window.confirm(`Delete "${ringtone.name}" from saved ringtones? Alarms already using it will keep their sound.`)) return;

  const isUsedByAlarm = alarms.some((alarm) => alarm.ringtone === id);
  let alarmsSaved = true;
  try {
    if (isUsedByAlarm) {
      const archivedRingtone = { ...ringtone, deleted: true };
      await storeRingtone(archivedRingtone);
      allRingtones = allRingtones.map((item) => item.id === id ? archivedRingtone : item);
      for (const alarm of alarms) {
        if (alarm.ringtone === id) alarm.ringtoneName = ringtone.name;
      }
      alarmsSaved = saveAlarms();
    } else {
      await removeRingtoneFromStorage(id);
      allRingtones = allRingtones.filter((item) => item.id !== id);
      const objectUrl = customRingtoneUrls.get(id);
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        customRingtoneUrls.delete(id);
      }
    }

    savedRingtones = savedRingtones.filter((item) => item.id !== id);
    renderRingtoneChoices();
    renderAlarms();
    if (!alarmsSaved) {
      showStatus("Removed from ringtone choices. Existing alarms keep their sound, but alarm details could not be saved.");
    } else {
      showStatus(isUsedByAlarm
        ? "Removed from ringtone choices. Existing alarms will keep using it."
        : "Custom ringtone deleted.");
    }
  } catch (error) {
    showStatus("Could not delete this ringtone from this device.");
  }
}

async function cleanupOrphanedRingtones() {
  const alarmsUsing = new Set(alarms.map((alarm) => alarm.ringtone));
  const orphaned = allRingtones.filter((ringtone) => ringtone.deleted && !alarmsUsing.has(ringtone.id));
  for (const ringtone of orphaned) {
    await removeRingtoneFromStorage(ringtone.id);
    allRingtones = allRingtones.filter((item) => item.id !== ringtone.id);
    const objectUrl = customRingtoneUrls.get(ringtone.id);
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      customRingtoneUrls.delete(ringtone.id);
    }
  }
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
  const importantAlarmsDue = alarms.filter((alarm) =>
    alarm.priority === "important" &&
    !alarm.stopped &&
    Date.parse(alarm.dueAt) <= now
  );
  if (dueAlarms.length === 0 && importantAlarmsDue.length === 0) return;

  for (const alarm of dueAlarms) {
    alarm.fired = true;
  }

  const names = dueAlarms.map((alarm) => alarm.name).join(", ");
  let notified = false;

  if (dueAlarms.length > 0 && "Notification" in window && Notification.permission === "granted") {
    try {
      new Notification("Your Trusty Alarm", { body: `Alarm due: ${names}` });
      notified = true;
    } catch (error) {
      showStatus("A notification could not be shown. Keep this page open to see alarms when they are due.");
    }
  }

  let startImportantLoop = false;
  if (importantAlarmsDue.length > 0) {
    const importantNames = importantAlarmsDue.map((alarm) => alarm.name).join(", ");
    const importantMessage = `Important alarm due: ${importantNames}`;
    if (alarmAlertMessage.textContent !== importantMessage) {
      alarmAlertMessage.textContent = importantMessage;
    }
    alarmAlert.hidden = false;
    if (!importantAlarmLoopActive) {
      importantAlarmLoopActive = true;
      stopAlarmButton.hidden = true;
      startImportantLoop = true;
    }
  } else if (dueAlarms.length > 0 && !notified) {
    alarmAlertMessage.textContent = `Alarm due: ${names}`;
    alarmAlert.hidden = false;
    stopAlarmButton.hidden = true;
  }

  if (dueAlarms.length > 0) {
    saveAlarms();
    renderAlarms();
  }
  for (const alarm of dueAlarms.filter((item) => item.priority !== "important")) {
    await playRingtone(alarm.ringtone, true);
  }

  if (startImportantLoop && importantAlarmLoopActive) {
    stopAlarmButton.hidden = false;
    const started = await playRingtone(importantRingtone.id, true);
    if (!started) showStatus("Important alarm is due, but its sound could not start. Press Stop to dismiss it.");
  }
}

recordButton.addEventListener("click", startRingtoneRecording);
saveRingtoneButton.addEventListener("click", savePendingRingtone);
customRingtoneFileInput.addEventListener("change", loadRingtoneFile);
document.querySelectorAll("[data-preview-ringtone]").forEach((button) => {
  button.addEventListener("click", () => playRingtone(button.dataset.previewRingtone));
});
stopButton.addEventListener("click", () => {
  if (!recorder || recorder.state !== "recording") return;
  stopButton.disabled = true;
  showRingtoneStatus("Saving your recording...");
  recorder.stop();
});

stopAlarmButton.addEventListener("click", () => {
  const now = Date.now();
  for (const alarm of alarms) {
    if (alarm.priority === "important" && Date.parse(alarm.dueAt) <= now) {
      alarm.stopped = true;
    }
  }

  importantAlarmLoopActive = false;
  importantAlarmAudio.loop = false;
  importantAlarmAudio.pause();
  importantAlarmAudio.currentTime = 0;
  stopAlarmButton.hidden = true;
  alarmAlert.hidden = true;
  renderAlarms();
  const saved = saveAlarms();
  showStatus(saved
    ? "Important alarm stopped."
    : "Important alarm stopped, but its stopped status could not be saved.");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = nameInput.value.trim();
  const dueAt = new Date(dueInput.value);
  const priorityInput = form.querySelector('input[name="priority"]:checked');
  const priority = priorityInput?.value;
  const ringtoneInput = form.querySelector('input[name="ringtone"]:checked');
  const ringtoneIsBuiltIn = builtInRingtones.some((ringtone) => ringtone.id === ringtoneInput?.value);
  const ringtoneIsSavedCustom = savedRingtones.some((ringtone) => ringtone.id === ringtoneInput?.value);
  if (!name || !dueInput.value || !Number.isFinite(dueAt.getTime())) {
    showStatus("Enter an alarm name and a valid due date and time.");
    return;
  }
  if (priority !== "regular" && priority !== "important") {
    showStatus("Choose whether this alarm is Regular or Important.");
    return;
  }
  if (priority === "regular" && (!ringtoneInput || (!ringtoneIsBuiltIn && !ringtoneIsSavedCustom))) {
    showStatus("Choose one available ringtone for this alarm.");
    return;
  }

  alarms.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    dueAt: dueAt.toISOString(),
    priority,
    ringtone: priority === "important" ? importantRingtone.id : ringtoneInput.value,
    stopped: false,
    fired: false
  });

  if (saveAlarms()) showStatus("Alarm saved on this device.");
  renderAlarms();
  form.reset();
  updateRingtonePicker();
  await requestNotificationPermission();
  checkAlarms();
});

nameInput.addEventListener("input", updateRingtonePicker);
dueInput.addEventListener("input", updateRingtonePicker);
dueInput.addEventListener("change", updateRingtonePicker);
form.querySelectorAll('input[name="priority"]').forEach((radio) => {
  radio.addEventListener("change", updateRingtonePicker);
});
loadSavedRingtones();
renderAlarms();
updateRingtonePicker();
updateClock();
checkAlarms();
setInterval(() => {
  updateClock();
  checkAlarms();
}, 1000);

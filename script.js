const storageKey = "your-trusty-alarm-alarms";
const bestStreakStorageKey = "your-trusty-alarm-best-streak";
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
const formTitle = document.querySelector("#alarm-form-title");
const nameInput = document.querySelector("#alarm-name");
const dueDateInput = document.querySelector("#alarm-due-date");
const dueTimeInput = document.querySelector("#alarm-due-time");
const repeatDailyInput = document.querySelector("#alarm-repeat-daily");
const cancelEditButton = document.querySelector("#cancel-edit-button");
const lightModeButton = document.querySelector("#light-mode-button");
const darkModeButton = document.querySelector("#dark-mode-button");
const importantRingtoneChoice = document.querySelector("#important-ringtone-choice");
const clock = document.querySelector("#clock");
const currentDate = document.querySelector("#current-date");
const timeGreeting = document.querySelector("#time-greeting");
const nextAlarmCountdown = document.querySelector("#next-alarm-countdown");
const currentStreakStat = document.querySelector("#current-streak-stat");
const bestStreakStat = document.querySelector("#best-streak-stat");
const alarmList = document.querySelector("#alarm-list");
const emptyMessage = document.querySelector("#empty-message");
const appStatus = document.querySelector("#app-status");
const alarmDialog = document.querySelector("#alarm-dialog");
const alarmDialogMessage = document.querySelector("#alarm-dialog-message");
const importantAlarmTasks = document.querySelector("#important-alarm-tasks");
const alarmMathQuestion = document.querySelector("#alarm-math-question");
const alarmMathAnswer = document.querySelector("#alarm-math-answer");
const alarmPhrase = document.querySelector("#alarm-phrase");
const alarmPhraseAnswer = document.querySelector("#alarm-phrase-answer");
const alarmTaskStatus = document.querySelector("#alarm-task-status");
const alarmSnoozeButton = document.querySelector("#alarm-snooze-button");
const alarmStopButton = document.querySelector("#alarm-stop-button");
const alarmWakeSliderWrap = document.querySelector("#alarm-wake-slider-wrap");
const alarmWakeSlider = document.querySelector("#alarm-wake-slider");
const recordButton = document.querySelector("#record-button");
const stopButton = document.querySelector("#stop-button");
const saveRingtoneButton = document.querySelector("#save-ringtone-button");
const customRingtoneFileInput = document.querySelector("#custom-ringtone-file");
const customRingtoneNameInput = document.querySelector("#custom-ringtone-name");
const ringtonePreview = document.querySelector("#ringtone-preview");
const ringtoneStatus = document.querySelector("#ringtone-status");
const customRingtoneChoices = document.querySelector("#custom-ringtone-choices");
const customRingtoneEmpty = document.querySelector("#custom-ringtone-empty");
const ringtonePicker = document.querySelector(".ringtone-picker");
const firstAlarmNote = document.querySelector("#first-alarm-note");
const ringtoneDatabasePromise = openRingtoneDatabase();
let alarms = loadAlarms();
let bestRecordedStreak = loadBestRecordedStreak();
let editingAlarmId = null;
let activeImportantChallenge = null;
let activeDialogAlarmId = null;
let currentThemePeriod = null;
let nextThemeBoundary = null;
let manualThemeOverride = null;
const activeAlarmPlayers = new Map();
let recorder = null;
let recordingStream = null;
let recordingFailed = false;
let allRingtones = [];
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

function getRingtoneUrl(id) {
  const customRingtone = allRingtones.find((ringtone) => ringtone.id === id) ||
    (pendingRingtone?.id === id ? pendingRingtone : null);
  return customRingtone ? getCustomRingtoneUrl(customRingtone) : getBuiltInRingtoneUrl(id);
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

async function playRingtone(id) {
  if (activeAlarmPlayers.size > 0) {
    showStatus("Stop each ringing alarm before previewing another ringtone.");
    return false;
  }

  const player = ringtonePreview;
  try {
    player.src = getRingtoneUrl(id);
    ringtonePreview.hidden = false;
    player.controls = true;
    player.loop = false;
    player.currentTime = 0;
    await player.play();
    return true;
  } catch (error) {
    showRingtoneStatus("This ringtone could not be played by your browser.");
    return false;
  }
}

async function startAlarmRingtone(alarm) {
  if (activeAlarmPlayers.has(alarm.id)) return;

  let player = null;
  try {
    player = new Audio();
    player.src = getRingtoneUrl(
      alarm.priority === "important" ? importantRingtone.id : alarm.ringtone
    );
    player.loop = true;
    activeAlarmPlayers.set(alarm.id, player);
    await player.play();
  } catch (error) {
    if (!alarms.find((item) => item.id === alarm.id)?.ringing) return;
    if (!activeAlarmPlayers.has(alarm.id)) activeAlarmPlayers.set(alarm.id, player);
    showStatus(`"${alarm.name}" is ringing, but its sound could not start automatically. Stop it from the alarm list.`);
  }
}

function stopAlarmRingtone(id) {
  const player = activeAlarmPlayers.get(id);
  activeAlarmPlayers.delete(id);
  if (!player) return;

  player.loop = false;
  player.pause();
  player.currentTime = 0;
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
  const selectedRingtoneId = form.querySelector('input[name="ringtone"]:checked')?.value ||
    alarms.find((alarm) => alarm.id === editingAlarmId)?.ringtone;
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
  const dueAt = getDueDateTime();
  const priorityInput = form.querySelector('input[name="priority"]:checked');
  const hasValidAlarmDetails = Boolean(
    nameInput.value.trim() &&
    dueAt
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
    return validAlarms.map((alarm) => {
      const repeatDaily = alarm.repeatDaily === true;
      const repeatStartAt = repeatDaily &&
        typeof alarm.repeatStartAt === "string" &&
        Number.isFinite(Date.parse(alarm.repeatStartAt))
        ? new Date(alarm.repeatStartAt).toISOString()
        : repeatDaily ? alarm.dueAt : null;
      const wasImportantAlarmRinging = alarm.priority === "important" &&
        alarm.fired === true &&
        alarm.stopped !== true &&
        Date.parse(alarm.dueAt) <= Date.now();
      const isRinging = alarm.ringing === true || (
        typeof alarm.ringing !== "boolean" && wasImportantAlarmRinging
      );
      return {
        ...alarm,
        repeatDaily,
        repeatTime: repeatDaily
          ? isValidRepeatTime(alarm.repeatTime) ? alarm.repeatTime : formatAlarmTime(new Date(alarm.dueAt))
          : null,
        repeatStartAt,
        ringing: isRinging,
        ...(repeatDaily ? {
          streakCount: Number.isSafeInteger(alarm.streakCount) && alarm.streakCount >= 0
            ? alarm.streakCount
            : 0,
          snoozesThisOccurrence: Number.isSafeInteger(alarm.snoozesThisOccurrence) &&
            alarm.snoozesThisOccurrence >= 0
            ? Math.min(alarm.snoozesThisOccurrence, 3)
            : 0,
          ringingSince: isRinging && Number.isFinite(Date.parse(alarm.ringingSince))
            ? new Date(alarm.ringingSince).toISOString()
            : isRinging ? new Date().toISOString() : null
        } : {})
      };
    });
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

function loadBestRecordedStreak() {
  try {
    const saved = localStorage.getItem(bestStreakStorageKey);
    if (saved === null) return 0;

    const streak = JSON.parse(saved);
    if (!Number.isSafeInteger(streak) || streak < 0) {
      throw new Error("Saved best streak is invalid.");
    }
    return streak;
  } catch (error) {
    showStatus("The best streak could not be loaded on this device.");
    return 0;
  }
}

function formatStreakDays(streak) {
  return `${streak} day${streak === 1 ? "" : "s"}`;
}

function updateStreakStats() {
  const highestCurrentStreak = alarms.reduce((highest, alarm) =>
    alarm.repeatDaily && Number.isSafeInteger(alarm.streakCount)
      ? Math.max(highest, alarm.streakCount)
      : highest,
  0);

  if (highestCurrentStreak > bestRecordedStreak) {
    bestRecordedStreak = highestCurrentStreak;
    try {
      localStorage.setItem(bestStreakStorageKey, JSON.stringify(bestRecordedStreak));
    } catch (error) {
      showStatus("The best streak could not be saved on this device.");
    }
  }

  currentStreakStat.textContent = formatStreakDays(highestCurrentStreak);
  bestStreakStat.textContent = formatStreakDays(bestRecordedStreak);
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

function formatAlarmTime(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function isValidRepeatTime(value) {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(":").map(Number);
  return hours < 24 && minutes < 60;
}

function formatDateTimeLocal(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function alarmSchedulesOverlap(first, second) {
  if (Date.parse(first.dueAt) === Date.parse(second.dueAt)) return true;

  const firstIsDaily = first.repeatDaily === true;
  const secondIsDaily = second.repeatDaily === true;
  const firstStart = new Date(firstIsDaily ? first.repeatStartAt || first.dueAt : first.dueAt);
  const secondStart = new Date(secondIsDaily ? second.repeatStartAt || second.dueAt : second.dueAt);
  const firstTime = firstIsDaily ? first.repeatTime : formatAlarmTime(firstStart);
  const secondTime = secondIsDaily ? second.repeatTime : formatAlarmTime(secondStart);
  if (firstTime !== secondTime) return false;

  const firstDate = formatDateTimeLocal(firstStart).slice(0, 10);
  const secondDate = formatDateTimeLocal(secondStart).slice(0, 10);
  if (firstIsDaily && secondIsDaily) return true;
  if (firstIsDaily) return secondDate >= firstDate;
  if (secondIsDaily) return firstDate >= secondDate;
  return firstDate === secondDate;
}

function getDueDateTime() {
  if (!dueDateInput.value || !dueTimeInput.value) return null;
  const dueAt = new Date(`${dueDateInput.value}T${dueTimeInput.value}`);
  return Number.isFinite(dueAt.getTime()) ? dueAt : null;
}

function getNextDailyOccurrence(dueAt, now, repeatTime) {
  const next = new Date(dueAt);
  const [hours, minutes] = repeatTime.split(":").map(Number);

  do {
    next.setDate(next.getDate() + 1);
    next.setHours(hours, minutes, 0, 0);
  } while (next <= now);

  return next;
}

function renderAlarms() {
  sortAlarms();
  alarmList.replaceChildren();
  const activeRingingAlarm = getRingingAlarm();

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
    if (alarm.repeatDaily) {
      const repeat = document.createElement("span");
      repeat.className = "alarm-repeat";
      repeat.textContent = "Repeats every day";
      const streak = document.createElement("span");
      streak.className = "alarm-streak";
      const streakCount = alarm.streakCount || 0;
      streak.textContent = `STREAK: ${streakCount} DAY${streakCount === 1 ? "" : "S"}`;
      details.append(repeat, streak);
    }
    item.append(details);

    const actions = document.createElement("div");
    actions.className = "alarm-actions";
    if (alarm.ringing && alarm.id === activeRingingAlarm?.id) {
      if (alarm.priority === "important") {
        const taskNotice = document.createElement("span");
        taskNotice.className = "alarm-fired";
        taskNotice.textContent = "Complete tasks in the alarm popup";
        actions.append(taskNotice);
      } else {
        const stopButton = document.createElement("button");
        stopButton.type = "button";
        stopButton.className = "stop-alarm-item-button";
        stopButton.textContent = "Stop";
        stopButton.setAttribute("aria-label", `Stop ${alarm.name}`);
        stopButton.addEventListener("click", () => stopAlarm(alarm.id));
        actions.append(stopButton);
      }
    } else if (alarm.ringing) {
      const waiting = document.createElement("span");
      waiting.className = "alarm-fired";
      waiting.textContent = "Waiting to ring";
      actions.append(waiting);
    } else if (alarm.fired) {
      const fired = document.createElement("span");
      fired.className = "alarm-fired";
      fired.textContent = "Alarm sounded";
      actions.append(fired);
    } else if (
      activeRingingAlarm &&
      Date.parse(alarm.dueAt) <= Date.now()
    ) {
      const waiting = document.createElement("span");
      waiting.className = "alarm-fired";
      waiting.textContent = "Waiting to ring";
      actions.append(waiting);
    }

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => editAlarm(alarm.id));
    actions.append(editButton);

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
  updateStreakStats();
}

function updateAlarmAlert() {
  const activeAlarm = getRingingAlarm();
  if (!activeAlarm) {
    if (alarmDialog.open) alarmDialog.close();
    activeImportantChallenge = null;
    activeDialogAlarmId = null;
    return;
  }

  if (activeDialogAlarmId !== activeAlarm.id) {
    alarmWakeSlider.value = "0";
    activeDialogAlarmId = activeAlarm.id;
  }
  const isImportant = activeAlarm.priority === "important";
  alarmSnoozeButton.hidden = isImportant;
  alarmWakeSliderWrap.hidden = isImportant;
  alarmStopButton.hidden = !isImportant;
  importantAlarmTasks.hidden = !isImportant;
  alarmStopButton.textContent = isImportant ? "Check answers & stop" : "Stop alarm";
  alarmDialogMessage.textContent = `"${activeAlarm.name}" is ringing.`;
  alarmDialog.dataset.alarmPriority = activeAlarm.priority || "regular";
  if (isImportant) prepareImportantChallenge(activeAlarm.id);
  else activeImportantChallenge = null;
  if (!alarmDialog.open) alarmDialog.showModal();
}

function prepareImportantChallenge(alarmId) {
  if (activeImportantChallenge?.alarmId === alarmId) return;

  const firstNumber = Math.floor(Math.random() * 10) + 1;
  const secondNumber = Math.floor(Math.random() * 10) + 1;
  const useAddition = Math.random() < 0.5;
  const largerNumber = Math.max(firstNumber, secondNumber);
  const smallerNumber = Math.min(firstNumber, secondNumber);
  const leftNumber = useAddition ? firstNumber : largerNumber;
  const rightNumber = useAddition ? secondNumber : smallerNumber;
  const answer = useAddition
    ? firstNumber + secondNumber
    : largerNumber - smallerNumber;
  const phrases = [
    "wake up and shine",
    "today is a fresh start",
    "ready for a new day"
  ];
  const phrase = phrases[Math.floor(Math.random() * phrases.length)];

  activeImportantChallenge = { alarmId, answer, phrase, completed: false };
  alarmMathQuestion.textContent = `Solve: ${leftNumber} ${useAddition ? "+" : "-"} ${rightNumber} =`;
  alarmMathAnswer.value = "";
  alarmPhrase.textContent = phrase;
  alarmPhraseAnswer.value = "";
  alarmTaskStatus.textContent = "";
}

function completeImportantAlarmTasks(alarm) {
  const challenge = activeImportantChallenge;
  if (!alarm || alarm.priority !== "important" || challenge?.alarmId !== alarm.id) return;

  const mathIsCorrect = alarmMathAnswer.value !== "" &&
    Number(alarmMathAnswer.value) === challenge.answer;
  const phraseIsCorrect = alarmPhraseAnswer.value.trim().toLowerCase().replace(/\s+/g, " ") ===
    challenge.phrase;
  if (!mathIsCorrect || !phraseIsCorrect) {
    alarmTaskStatus.textContent = "Both answers need to be correct to stop the alarm.";
    (mathIsCorrect ? alarmPhraseAnswer : alarmMathAnswer).focus();
    return;
  }

  challenge.completed = true;
  stopAlarm(alarm.id);
}

function getRingingAlarm() {
  return alarms.find((alarm) => alarm.ringing);
}

function editAlarm(id) {
  const alarm = alarms.find((item) => item.id === id);
  if (!alarm) return;

  editingAlarmId = alarm.id;
  nameInput.value = alarm.name;
  const [dueDate, dueTime] = formatDateTimeLocal(new Date(alarm.dueAt)).split("T");
  dueDateInput.value = dueDate;
  dueTimeInput.value = dueTime;
  repeatDailyInput.checked = alarm.repeatDaily === true;
  form.querySelectorAll('input[name="priority"]').forEach((radio) => {
    radio.checked = radio.value === alarm.priority;
  });
  form.querySelectorAll('input[name="ringtone"]').forEach((radio) => {
    radio.checked = radio.value === alarm.ringtone;
  });

  formTitle.textContent = "Edit an alarm";
  form.querySelector('button[type="submit"]').textContent = "Save changes";
  cancelEditButton.hidden = false;
  updateRingtonePicker();
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetAlarmForm() {
  editingAlarmId = null;
  form.reset();
  formTitle.textContent = "Add an alarm";
  form.querySelector('button[type="submit"]').textContent = "Add";
  cancelEditButton.hidden = true;
  updateRingtonePicker();
}

function deleteAlarm(id) {
  const alarm = alarms.find((item) => item.id === id);
  if (alarm?.ringing && alarm.priority === "important") {
    showStatus("Complete both tasks in the alarm popup before deleting this important alarm.");
    return;
  }
  if (!alarm || !window.confirm(`Delete the alarm "${alarm.name}"?`)) return;

  const previousAlarms = alarms;
  alarms = alarms.filter((item) => item.id !== id);
  if (!saveAlarms()) {
    alarms = previousAlarms;
    renderAlarms();
    return;
  }

  stopAlarmRingtone(id);
  if (editingAlarmId === id) resetAlarmForm();
  renderAlarms();
  updateAlarmAlert();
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
  updateTheme(now);
  const hour = now.getHours();
  timeGreeting.textContent = hour >= 5 && hour < 12
    ? "Rise & shine, sleepyhead! ☀️"
    : hour >= 12 && hour < 18
      ? "Hope your day is going gently. 🌼"
      : hour >= 18 && hour < 22
        ? "Take it slow this evening. 🌙"
        : "Sweet dreams, sleepyhead. ✨";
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
  updateNextAlarmCountdown(now);
}

function updateNextAlarmCountdown(now) {
  const nextAlarm = alarms
    .filter((alarm) => !alarm.ringing && !alarm.fired && Date.parse(alarm.dueAt) > now.getTime())
    .sort((first, second) => Date.parse(first.dueAt) - Date.parse(second.dueAt))[0];

  if (!nextAlarm) {
    nextAlarmCountdown.textContent = alarms.length
      ? "No upcoming alarms. Enjoy the quiet. 🌙"
      : "No alarms yet. Rest easy. ☁️";
    return;
  }

  const minutesUntilAlarm = Math.ceil((Date.parse(nextAlarm.dueAt) - now.getTime()) / 60000);
  const hours = Math.floor(minutesUntilAlarm / 60);
  const minutes = minutesUntilAlarm % 60;
  const timeUntilAlarm = hours > 0
    ? `${hours}h ${minutes}m`
    : `${minutes} minute${minutes === 1 ? "" : "s"}`;
  nextAlarmCountdown.textContent = `Next up: ${nextAlarm.name} in ${timeUntilAlarm}`;
}

function updateTheme(now) {
  const scheduledTheme = now.getHours() >= 8 && now.getHours() < 20 ? "light" : "dark";
  if (scheduledTheme !== currentThemePeriod || !nextThemeBoundary || now >= nextThemeBoundary) {
    currentThemePeriod = scheduledTheme;
    manualThemeOverride = null;
    nextThemeBoundary = new Date(now);
    nextThemeBoundary.setHours(scheduledTheme === "light" ? 20 : 8, 0, 0, 0);
    if (nextThemeBoundary <= now) nextThemeBoundary.setDate(nextThemeBoundary.getDate() + 1);
  }

  applyTheme(manualThemeOverride || scheduledTheme);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  lightModeButton.setAttribute("aria-pressed", String(theme === "light"));
  darkModeButton.setAttribute("aria-pressed", String(theme === "dark"));
}

function chooseTheme(theme) {
  updateTheme(new Date());
  manualThemeOverride = theme;
  applyTheme(theme);
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    showStatus("This browser cannot show system notifications. Keep this page open to see alarms.");
    return;
  }
  if (Notification.permission === "denied") {
    showStatus("Allow notifications for this site in your browser settings to see alarms over other tabs.");
    return;
  }
  if (Notification.permission !== "default") return;

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      showStatus("Allow notifications for this site in your browser settings to see alarms over other tabs.");
    }
  } catch (error) {
    showStatus("Notifications could not be enabled. Check this site's browser notification settings.");
  }
}

function checkAlarms() {
  if (!ringtoneReady) return;

  const now = Date.now();
  const dueAlarms = [];
  if (!getRingingAlarm()) {
    const nextDueAlarm = alarms
      .filter((alarm) => !alarm.ringing && !alarm.fired && Date.parse(alarm.dueAt) <= now)
      .sort((first, second) => Date.parse(first.dueAt) - Date.parse(second.dueAt))[0];
    if (nextDueAlarm) dueAlarms.push(nextDueAlarm);
  }
  let alarmsChanged = dueAlarms.length > 0;

  for (const alarm of dueAlarms) {
    alarm.ringing = true;
    alarm.stopped = false;
    if (alarm.repeatDaily) {
      alarm.ringingSince = new Date(now).toISOString();
      alarm.dueAt = getNextDailyOccurrence(new Date(alarm.dueAt), new Date(now), alarm.repeatTime).toISOString();
      alarm.fired = false;
    } else {
      alarm.fired = true;
    }
  }

  const overdueRingingDailyAlarms = alarms.filter((alarm) =>
    alarm.ringing &&
    alarm.repeatDaily &&
    Date.parse(alarm.dueAt) <= now
  );
  for (const alarm of overdueRingingDailyAlarms) {
    alarm.dueAt = getNextDailyOccurrence(new Date(alarm.dueAt), new Date(now), alarm.repeatTime).toISOString();
    alarm.fired = false;
    alarm.stopped = false;
    alarmsChanged = true;
  }

  if (dueAlarms.length > 0 && "Notification" in window && Notification.permission === "granted") {
    try {
      const names = dueAlarms.map((alarm) => alarm.name).join(", ");
      new Notification("Your Trusty Alarm", {
        body: `Alarm due: ${names}`,
        requireInteraction: true,
        tag: "your-trusty-alarm-alarm"
      });
    } catch (error) {
      showStatus("A notification could not be shown. Keep this page open to see alarms when they are due.");
    }
  }

  if (alarmsChanged) {
    saveAlarms();
    renderAlarms();
  }

  const activeAlarm = getRingingAlarm();
  if (activeAlarm) startAlarmRingtone(activeAlarm);

  updateAlarmAlert();
}

function stopAlarm(id) {
  const alarm = alarms.find((item) => item.id === id);
  if (!alarm || !alarm.ringing) return;
  if (
    alarm.priority === "important" &&
    (activeImportantChallenge?.alarmId !== id || !activeImportantChallenge.completed)
  ) return;

  let streakReset = false;
  if (alarm.repeatDaily) {
    const ringingSince = Date.parse(alarm.ringingSince);
    const ringingDuration = Date.now() - ringingSince;
    const stoppedInTime = Number.isFinite(ringingSince) &&
      ringingDuration >= 0 &&
      ringingDuration <= 5 * 60 * 1000;
    const snoozedThreeTimes = alarm.snoozesThisOccurrence >= 3;
    if (stoppedInTime && !snoozedThreeTimes) {
      alarm.streakCount = (alarm.streakCount || 0) + 1;
    } else {
      alarm.streakCount = 0;
      streakReset = true;
    }
    alarm.snoozesThisOccurrence = 0;
    alarm.ringingSince = null;
  }

  alarm.ringing = false;
  alarm.stopped = true;
  stopAlarmRingtone(id);
  const saved = saveAlarms();
  renderAlarms();
  showStatus(saved
    ? `"${alarm.name}" stopped.${streakReset ? " Streak reset." : ""}`
    : `"${alarm.name}" stopped, but its stopped status could not be saved.`);
  checkAlarms();
}

function snoozeAlarm(id) {
  const alarm = alarms.find((item) => item.id === id);
  if (!alarm || !alarm.ringing || alarm.priority === "important") return;

  let streakBroken = false;
  if (alarm.repeatDaily) {
    const previousSnoozes = alarm.snoozesThisOccurrence || 0;
    alarm.snoozesThisOccurrence = Math.min(previousSnoozes + 1, 3);
    if (alarm.snoozesThisOccurrence === 3 && previousSnoozes < 3) {
      alarm.streakCount = 0;
      streakBroken = true;
    }
  }

  alarm.ringing = false;
  alarm.ringingSince = null;
  alarm.fired = false;
  alarm.stopped = false;
  alarm.dueAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  stopAlarmRingtone(id);
  const saved = saveAlarms();
  renderAlarms();
  showStatus(saved
    ? `"${alarm.name}" snoozed for 5 minutes.${streakBroken ? " Streak broken after 3 snoozes." : ""}`
    : `"${alarm.name}" snoozed, but its snooze could not be saved.`);
  checkAlarms();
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

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const wasEditing = editingAlarmId !== null;
  const existingAlarm = wasEditing ? alarms.find((alarm) => alarm.id === editingAlarmId) : null;
  if (wasEditing && !existingAlarm) {
    showStatus("This alarm could not be found. Choose it again from your alarm list.");
    resetAlarmForm();
    return;
  }

  const name = nameInput.value.trim();
  const dueAt = getDueDateTime();
  const priorityInput = form.querySelector('input[name="priority"]:checked');
  const priority = priorityInput?.value;
  const ringtoneInput = form.querySelector('input[name="ringtone"]:checked');
  const ringtoneIsBuiltIn = builtInRingtones.some((ringtone) => ringtone.id === ringtoneInput?.value);
  const ringtoneIsSavedCustom = savedRingtones.some((ringtone) => ringtone.id === ringtoneInput?.value);
  if (!name || !dueAt) {
    showStatus("Enter an alarm name and a valid due date and time.");
    return;
  }
  const proposedAlarm = {
    dueAt: dueAt.toISOString(),
    repeatDaily: repeatDailyInput.checked,
    repeatTime: repeatDailyInput.checked ? formatAlarmTime(dueAt) : null,
    repeatStartAt: repeatDailyInput.checked ? dueAt.toISOString() : null
  };
  const conflictingAlarm = alarms.some((alarm) =>
    alarm.id !== existingAlarm?.id &&
    alarmSchedulesOverlap(proposedAlarm, alarm)
  );
  if (conflictingAlarm) {
    showStatus("There is already an alarm at that date and time. Choose a different date or time.");
    return;
  }
  if (priority !== "regular" && priority !== "important") {
    showStatus("Choose whether this alarm is Regular or Important.");
    return;
  }
  if (existingAlarm?.ringing && existingAlarm.priority === "important" && priority !== "important") {
    showStatus("Complete both tasks in the alarm popup before changing this important alarm.");
    return;
  }
  if (priority === "regular" && (!ringtoneInput || (!ringtoneIsBuiltIn && !ringtoneIsSavedCustom))) {
    showStatus("Choose one available ringtone for this alarm.");
    return;
  }

  const updatedAlarm = {
    id: existingAlarm?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    dueAt: dueAt.toISOString(),
    priority,
    ringtone: priority === "important" ? importantRingtone.id : ringtoneInput.value,
    repeatDaily: repeatDailyInput.checked,
    repeatTime: repeatDailyInput.checked ? formatAlarmTime(dueAt) : null,
    repeatStartAt: repeatDailyInput.checked ? dueAt.toISOString() : null,
    ringing: existingAlarm?.ringing === true,
    ...(repeatDailyInput.checked ? {
      streakCount: existingAlarm?.repeatDaily ? existingAlarm.streakCount || 0 : 0,
      snoozesThisOccurrence: existingAlarm?.repeatDaily
        ? existingAlarm.snoozesThisOccurrence || 0
        : 0,
      ringingSince: existingAlarm?.repeatDaily && existingAlarm.ringing
        ? existingAlarm.ringingSince
        : null
    } : {}),
    stopped: false,
    fired: existingAlarm?.ringing === true
      ? dueAt.getTime() <= Date.now()
      : false
  };

  if (existingAlarm) {
    const alarmIndex = alarms.indexOf(existingAlarm);
    alarms[alarmIndex] = updatedAlarm;
    if (!saveAlarms()) {
      alarms[alarmIndex] = existingAlarm;
      renderAlarms();
      return;
    }
    showStatus("Alarm updated and saved on this device.");
    if (updatedAlarm.ringing) {
      stopAlarmRingtone(updatedAlarm.id);
      startAlarmRingtone(updatedAlarm);
    }
  } else {
    alarms.push(updatedAlarm);
    if (saveAlarms()) showStatus("Alarm saved on this device.");
  }

  renderAlarms();
  updateAlarmAlert();
  resetAlarmForm();
  if (!wasEditing) await requestNotificationPermission();
  checkAlarms();
});

cancelEditButton.addEventListener("click", resetAlarmForm);
alarmDialog.addEventListener("cancel", (event) => event.preventDefault());
alarmSnoozeButton.addEventListener("click", () => {
  const alarm = getRingingAlarm();
  if (alarm) snoozeAlarm(alarm.id);
});
alarmWakeSlider.addEventListener("input", () => {
  if (Number(alarmWakeSlider.value) < 100) return;
  const alarm = getRingingAlarm();
  if (alarm && alarm.priority !== "important") stopAlarm(alarm.id);
});
alarmWakeSlider.addEventListener("change", () => {
  if (Number(alarmWakeSlider.value) < 100) alarmWakeSlider.value = "0";
});
alarmStopButton.addEventListener("click", () => {
  const alarm = getRingingAlarm();
  if (!alarm) return;
  if (alarm.priority === "important") {
    completeImportantAlarmTasks(alarm);
  } else {
    stopAlarm(alarm.id);
  }
});
lightModeButton.addEventListener("click", () => chooseTheme("light"));
darkModeButton.addEventListener("click", () => chooseTheme("dark"));
nameInput.addEventListener("input", updateRingtonePicker);
for (const dueInput of [dueDateInput, dueTimeInput]) {
  dueInput.addEventListener("input", updateRingtonePicker);
  dueInput.addEventListener("change", updateRingtonePicker);
}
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

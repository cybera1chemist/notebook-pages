const recordButton = document.querySelector("#record-button");
const recordButtonLabel = document.querySelector("#record-button-label");
const recordingStatus = document.querySelector("#recording-status");
const waveform = document.querySelector("#waveform");
const waveformContext = waveform.getContext("2d");
const initialPrompt = "请富有感情地朗诵忏悔诗";
const initialHint = "（点击上方按钮开始录音，再次点击停止）";

let mediaRecorder = null;
let microphoneStream = null;
let recordedChunks = [];
let isRequestingMicrophone = false;
let recordedWaveform = null;
let waveformAudioContext = null;
let waveformAnalyser = null;
let waveformSamples = [];
let waveformFrame = null;

function resizeWaveform() {
  const bounds = waveform.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  waveform.width = Math.max(1, Math.round(bounds.width * pixelRatio));
  waveform.height = Math.max(1, Math.round(bounds.height * pixelRatio));
  drawWaveform();
}

function drawWaveform() {
  const context = waveformContext;
  const width = waveform.width;
  const height = waveform.height;
  const centerY = height / 2;
  const pixelRatio = window.devicePixelRatio || 1;

  context.clearRect(0, 0, width, height);
  context.lineWidth = Math.max(1, pixelRatio * 1.5);
  context.strokeStyle = "rgba(110, 81, 177, 0.3)";
  context.beginPath();
  context.moveTo(0, centerY);
  context.lineTo(width, centerY);
  context.stroke();

  if (!recordedWaveform || recordedWaveform.length === 0) {
    return;
  }

  const gradient = context.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, "#e07cae");
  gradient.addColorStop(0.5, "#8b70e8");
  gradient.addColorStop(1, "#62bdd4");
  context.strokeStyle = gradient;
  context.lineWidth = 2.4 * pixelRatio;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();

  for (let index = 0; index < recordedWaveform.length; index += 1) {
    const x = (index / (recordedWaveform.length - 1)) * width;
    const amplitude = recordedWaveform[index] * height * 0.43;
    const y = centerY - amplitude;
    if (index === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }
  context.stroke();

  context.globalAlpha = 0.45;
  context.beginPath();
  for (let index = 0; index < recordedWaveform.length; index += 1) {
    const x = (index / (recordedWaveform.length - 1)) * width;
    const y = centerY + recordedWaveform[index] * height * 0.43;
    if (index === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }
  context.stroke();
  context.globalAlpha = 1;
}

function setStatus(message, hint = "") {
  recordingStatus.replaceChildren();
  recordingStatus.append(document.createTextNode(message));
  if (hint) {
    recordingStatus.append(document.createElement("br"));
    const hintText = document.createElement("span");
    hintText.textContent = hint;
    recordingStatus.append(hintText);
  }
}

function releaseMicrophone() {
  if (microphoneStream) {
    for (const track of microphoneStream.getTracks()) {
      track.stop();
    }
    microphoneStream = null;
  }
}

function captureWaveformSample() {
  if (!waveformAnalyser) {
    return;
  }

  const samples = new Float32Array(waveformAnalyser.fftSize);
  waveformAnalyser.getFloatTimeDomainData(samples);
  let squaredTotal = 0;
  for (const sample of samples) {
    squaredTotal += sample * sample;
  }
  waveformSamples.push(Math.min(1, Math.sqrt(squaredTotal / samples.length) * 7));
  waveformFrame = window.requestAnimationFrame(captureWaveformSample);
}

function stopWaveformCapture() {
  if (waveformFrame !== null) {
    window.cancelAnimationFrame(waveformFrame);
    waveformFrame = null;
  }
  waveformAnalyser = null;
  if (waveformAudioContext) {
    const context = waveformAudioContext;
    waveformAudioContext = null;
    context.close().catch((error) => {
      console.error("Could not close the waveform audio context.", error);
    });
  }
}

function handleRecordingStopped() {
  const samples = waveformSamples;
  waveformSamples = [];
  stopWaveformCapture();
  releaseMicrophone();

  const recording = new Blob(recordedChunks, {
    type: mediaRecorder.mimeType || "audio/webm"
  });
  recordedChunks = [];

  if (recording.size === 0) {
    recordButton.disabled = false;
    recordButtonLabel.textContent = "重新录音";
    setStatus("没有收到录音数据，请重新录制。");
    return;
  }

  if (samples.length === 0) {
    recordButton.disabled = false;
    recordButtonLabel.textContent = "重新录音";
    setStatus("录音已完成，但无法生成波形，请尝试重新录制。");
    return;
  }

  recordedWaveform = samples;
  drawWaveform();
  waveform.setAttribute("aria-label", "录音已完成的声音波形");
  recordButton.disabled = false;
  recordButtonLabel.textContent = "重新录音";
  setStatus("录制完成，忏悔诗已录下。");
}

async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("此浏览器不支持麦克风录音。", "请使用支持录音的浏览器并通过安全连接打开页面。");
    return;
  }

  isRequestingMicrophone = true;
  recordButton.disabled = true;
  recordButtonLabel.textContent = "正在连接麦克风";
  setStatus("正在请求麦克风权限……");

  try {
    microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    waveformAudioContext = new AudioContext();
    const microphoneSource = waveformAudioContext.createMediaStreamSource(microphoneStream);
    waveformAnalyser = waveformAudioContext.createAnalyser();
    waveformAnalyser.fftSize = 1024;
    microphoneSource.connect(waveformAnalyser);
    await waveformAudioContext.resume();
    waveformSamples = [];
    const mimeType = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4"
    ].find((type) => MediaRecorder.isTypeSupported(type));
    mediaRecorder = mimeType
      ? new MediaRecorder(microphoneStream, { mimeType })
      : new MediaRecorder(microphoneStream);
    recordedChunks = [];
    mediaRecorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    });
    mediaRecorder.addEventListener("stop", handleRecordingStopped, { once: true });
    mediaRecorder.addEventListener("error", (event) => {
      console.error("The audio recorder encountered an error.", event.error);
      releaseMicrophone();
      recordButton.disabled = false;
      recordButtonLabel.textContent = "重新录音";
      setStatus("录音发生错误，请检查麦克风后重试。");
      stopWaveformCapture();
    }, { once: true });
    mediaRecorder.start();
    recordButton.disabled = false;
    recordButtonLabel.textContent = "停止录音";
    recordButton.classList.add("is-recording");
    setStatus("聆听中……");
    captureWaveformSample();
  } catch (error) {
    stopWaveformCapture();
    releaseMicrophone();
    recordButtonLabel.textContent = recordedWaveform ? "重新录音" : "开始录音";
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      setStatus("无法访问麦克风。", "请允许浏览器使用麦克风后重试。");
    } else if (error instanceof DOMException && error.name === "NotFoundError") {
      setStatus("没有找到可用的麦克风。");
    } else {
      console.error("Could not start audio recording.", error);
      setStatus("无法开始录音，请检查麦克风后重试。");
    }
  } finally {
    isRequestingMicrophone = false;
    if (!mediaRecorder || mediaRecorder.state !== "recording") {
      recordButton.disabled = false;
    }
  }
}

recordButton.addEventListener("click", () => {
  if (isRequestingMicrophone) {
    return;
  }

  if (mediaRecorder && mediaRecorder.state === "recording") {
    recordButton.disabled = true;
    mediaRecorder.stop();
    recordButton.classList.remove("is-recording");
    recordButtonLabel.textContent = "正在整理录音";
    setStatus("录音结束，正在处理……");
    return;
  }

  startRecording();
});

window.addEventListener("resize", resizeWaveform);

if (typeof ResizeObserver === "function") {
  new ResizeObserver(resizeWaveform).observe(waveform);
}

recordButtonLabel.textContent = "开始录音";
setStatus(initialPrompt, initialHint);
resizeWaveform();
const recordButton = document.querySelector("#record-button");
const recordButtonLabel = document.querySelector("#record-button-label");
const recordingStatusContent = document.querySelector("#recording-status-content");
const waveform = document.querySelector("#waveform");
const waveformContext = waveform.getContext("2d");
const volumeWindowDuration = 0.05;
const minimumVoicedDuration = 2;
const minimumVoicedRatio = 0.15;
const statusTransitionDuration = 180;
const detectionVisibleDuration = 1500;
const detectionMessageDuration =
  detectionVisibleDuration + statusTransitionDuration * 2;

// 我自己可能需要经常调试的变量：
const waveformFullScale = 10 ** (-1 / 20);  // 波形图最大值
const volumeThresholdDbfs = -35;  // 检测玩家音量大小的阈值
const minimumRecordingDuration = 10;

let mediaRecorder = null;
let microphoneStream = null;
let recordedChunks = [];
let isRequestingMicrophone = false;
let recordedWaveform = null;
let statusTransitionTimer = null;
let qualifyingRecordingCount = 0;
let isUploadReady = false;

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
  context.strokeStyle = "rgba(84, 243, 220, 0.55)";
  context.beginPath();
  context.moveTo(0, centerY);
  context.lineTo(width, centerY);
  context.stroke();

  if (!recordedWaveform || recordedWaveform.length === 0) {
    return;
  }

  const gradient = context.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, "#ff78c8");
  gradient.addColorStop(0.5, "#9d7bff");
  gradient.addColorStop(1, "#55f4e3");
  context.fillStyle = gradient;

  const barCount = Math.min(
    recordedWaveform.length,
    Math.max(1, Math.floor(width / (4 * pixelRatio)))
  );
  const barWidth = width / barCount;
  const visibleBarWidth = Math.max(pixelRatio, barWidth * 0.65);

  for (let barIndex = 0; barIndex < barCount; barIndex += 1) {
    const sampleStart = Math.floor((barIndex * recordedWaveform.length) / barCount);
    const sampleEnd = Math.max(
      sampleStart + 1,
      Math.floor(((barIndex + 1) * recordedWaveform.length) / barCount)
    );
    let amplitude = 0;
    for (let sampleIndex = sampleStart; sampleIndex < sampleEnd; sampleIndex += 1) {
      amplitude = Math.max(amplitude, recordedWaveform[sampleIndex]);
    }

    const barHeight = Math.min(1, amplitude / waveformFullScale) * height * 0.86;
    const x = barIndex * barWidth + (barWidth - visibleBarWidth) / 2;
    context.fillRect(x, centerY - barHeight / 2, visibleBarWidth, barHeight);
  }
}

function setStatus(message, hint = "") {
  if (statusTransitionTimer !== null) {
    window.clearTimeout(statusTransitionTimer);
  }
  recordingStatusContent.classList.add("is-fading");
  statusTransitionTimer = window.setTimeout(() => {
    recordingStatusContent.replaceChildren();
    recordingStatusContent.append(document.createTextNode(message));
    if (hint) {
      recordingStatusContent.append(document.createElement("br"));
      const hintText = document.createElement("span");
      hintText.textContent = hint;
      recordingStatusContent.append(hintText);
    }
    recordingStatusContent.classList.remove("is-fading");
    statusTransitionTimer = null;
  }, statusTransitionDuration);
}

function releaseMicrophone() {
  if (microphoneStream) {
    for (const track of microphoneStream.getTracks()) {
      track.stop();
    }
    microphoneStream = null;
  }
}

function analyzeRecording(audioBuffer) {
  const sampleRate = audioBuffer.sampleRate;
  const windowSize = Math.max(1, Math.round(sampleRate * volumeWindowDuration));
  const channelCount = audioBuffer.numberOfChannels;
  const channels = Array.from({ length: channelCount }, (_, index) =>
    audioBuffer.getChannelData(index)
  );
  const frameCount = audioBuffer.length;
  let voicedDuration = 0;

  for (let windowStart = 0; windowStart < frameCount; windowStart += windowSize) {
    const windowEnd = Math.min(frameCount, windowStart + windowSize);
    let squaredTotal = 0;

    for (const channel of channels) {
      for (let sampleIndex = windowStart; sampleIndex < windowEnd; sampleIndex += 1) {
        squaredTotal += channel[sampleIndex] ** 2;
      }
    }

    const windowSampleCount = (windowEnd - windowStart) * channelCount;
    const rms = Math.sqrt(squaredTotal / windowSampleCount);
    const dbfs = rms === 0 ? -Infinity : 20 * Math.log10(rms);
    if (dbfs >= volumeThresholdDbfs) {
      voicedDuration += (windowEnd - windowStart) / sampleRate;
    }
  }

  const waveformBinCount = Math.min(frameCount, 2048);
  const waveformPeaks = new Float32Array(waveformBinCount);
  for (let binIndex = 0; binIndex < waveformBinCount; binIndex += 1) {
    const binStart = Math.floor((binIndex * frameCount) / waveformBinCount);
    const binEnd = Math.max(
      binStart + 1,
      Math.floor(((binIndex + 1) * frameCount) / waveformBinCount)
    );
    let peak = 0;
    for (const channel of channels) {
      for (let sampleIndex = binStart; sampleIndex < binEnd; sampleIndex += 1) {
        peak = Math.max(peak, Math.abs(channel[sampleIndex]));
      }
    }
    waveformPeaks[binIndex] = peak;
  }

  const voicedRatio = audioBuffer.duration > 0 ? voicedDuration / audioBuffer.duration : 0;
  return {
    isLoudEnough:
      voicedDuration >= minimumVoicedDuration && voicedRatio >= minimumVoicedRatio,
    duration: audioBuffer.duration,
    waveform: waveformPeaks
  };
}

async function decodeAndAnalyzeRecording(recording) {
  const audioContext = new AudioContext();
  try {
    const audioBuffer = await audioContext.decodeAudioData(await recording.arrayBuffer());
    return analyzeRecording(audioBuffer);
  } finally {
    try {
      await audioContext.close();
    } catch (error) {
      console.error("Could not close the recording analysis audio context.", error);
    }
  }
}

async function waitForDetectionMessage(startTime) {
  const remainingTime = detectionMessageDuration - (performance.now() - startTime);
  if (remainingTime > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remainingTime));
  }
}

async function handleRecordingStopped() {
  releaseMicrophone();
  const recording = new Blob(recordedChunks, {
    type: mediaRecorder.mimeType || "audio/webm"
  });
  recordedChunks = [];
  setStatus("检测录音是否合适中……");
  const detectionStartedAt = performance.now();

  try {
    if (recording.size === 0) {
      await waitForDetectionMessage(detectionStartedAt);
      recordedWaveform = null;
      drawWaveform();
      waveform.setAttribute("aria-label", "录音音量图，尚未生成");
      recordButton.disabled = false;
      recordButtonLabel.textContent = "重新录音";
      setStatus("没有收到录音数据，请重新录制。");
      return;
    }

    const result = await decodeAndAnalyzeRecording(recording);
    recordedWaveform = result.waveform;
    drawWaveform();
    waveform.setAttribute("aria-label", "录音已完成的音量图");

    await waitForDetectionMessage(detectionStartedAt);

    recordButton.disabled = false;
    if (result.duration < minimumRecordingDuration) {
      recordButtonLabel.textContent = "重新录音";
      setStatus("你真的有认真读完完整的忏悔诗吗？", "请重试一次！");
    } else if (!result.isLoudEnough) {
      recordButtonLabel.textContent = "重新录音";
      setStatus("你朗诵时的声音太小了。", "请再大声一点！");
    } else {
      qualifyingRecordingCount += 1;
      if (qualifyingRecordingCount === 1) {
        recordButtonLabel.textContent = "重新录音";
        setStatus("你朗诵时的语气太平淡了。", "请再富有感情一点！");
      } else {
        isUploadReady = true;
        recordButtonLabel.textContent = "上传录音";
        setStatus("录音合格，请点击上传录音。");
      }
    }
  } catch (error) {
    console.error("Could not analyze the recorded audio.", error);
    await waitForDetectionMessage(detectionStartedAt);

    recordedWaveform = null;
    drawWaveform();
    waveform.setAttribute("aria-label", "录音音量图，尚未生成");
    recordButton.disabled = false;
    recordButtonLabel.textContent = "重新录音";
    setStatus("无法检测录音音量，请重新录制。");
  }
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
    }, { once: true });
    mediaRecorder.start();
    recordButton.disabled = false;
    recordButtonLabel.textContent = "停止录音";
    recordButton.classList.add("is-recording");
    setStatus("聆听中……");
  } catch (error) {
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
  if (isRequestingMicrophone || isUploadReady) {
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
resizeWaveform();
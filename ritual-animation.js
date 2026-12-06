(() => {
  const ritual = document.querySelector(".ritual");
  const panel = document.querySelector(".recording-panel");
  const scroll = document.querySelector(".confession-scroll");
  const status = document.querySelector(".recording-status");
  const waveformFrame = document.querySelector(".waveform-frame");
  const button = document.querySelector("#record-button");
  const canvas = document.querySelector("#ritual-particles");
  const context = canvas.getContext("2d");
  const whiteout = document.querySelector(".ritual-whiteout");
  const finale = document.querySelector(".ritual-finale");
  const announcement = document.querySelector("#ritual-announcement");
  const completionStorageKey = "arg-game:fake-ending-completed";
  const particleCount = 2400;
  const particles = [];
  let width = 0;
  let height = 0;
  let mode = "drifting";
  let gatherStartedAt = 0;
  let uploadDuration = 0;
  let targets = [];
  let gatheredNumber = "999";
  let progressFill = null;
  let progressLabel = null;
  let gatherComplete = null;
  let numberParticleStart = null;
  let targetNumberPosition = { x: 0, y: 0 };
  let textLeft = 0;

  function makeParticle() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.16,
      vy: (Math.random() - 0.5) * 0.16,
      radius: 0.7 + Math.random() * 1.4,
      alpha: 0.18 + Math.random() * 0.27,
      hue: Math.random() * 360
    };
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (mode === "gathering" || mode === "gathered" || mode === "impact") {
      targets = makeTextTargets(gatheredNumber);
      if (mode === "gathered") {
        particles.forEach((particle, index) => {
          particle.x = targets[index].x;
          particle.y = targets[index].y;
        });
      }
    }
    if (ritual.classList.contains("is-ready") && !ritual.classList.contains("is-uploading")) {
      centerPanel();
    }
  }

  function centerPanel() {
    const transform = window.getComputedStyle(panel).transform;
    const currentOffset = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
    const waveBounds = waveformFrame.getBoundingClientRect();
    const buttonBounds = button.getBoundingClientRect();
    const center = (waveBounds.top + buttonBounds.bottom) / 2 - currentOffset;
    panel.style.setProperty("--ritual-center-offset", `${height / 2 - center}px`);
  }

  function makeTextTargets(number) {
    const mask = document.createElement("canvas");
    mask.width = Math.max(1, Math.round(width));
    mask.height = Math.max(1, Math.round(height));
    const maskContext = mask.getContext("2d", { willReadFrequently: true });
    const text = `已凝聚的声音：${number}`;
    const widestText = "已凝聚的声音：1000";
    let fontSize = Math.min(76, Math.max(24, width / 10));
    maskContext.font = `600 ${fontSize}px "Microsoft YaHei", sans-serif`;
    if (maskContext.measureText(widestText).width > width - 32) {
      fontSize *= (width - 32) / maskContext.measureText(widestText).width;
      maskContext.font = `600 ${fontSize}px "Microsoft YaHei", sans-serif`;
    }
    const textWidth = maskContext.measureText(text).width;
    textLeft = (width - textWidth) / 2;
    const prefixWidth = maskContext.measureText("已凝聚的声音：").width;
    const textY = Math.min(height - fontSize, height * 0.78);
    maskContext.textAlign = "center";
    maskContext.textBaseline = "middle";
    maskContext.fillStyle = "#fff";
    maskContext.fillText(text, width / 2, textY);
    targetNumberPosition = {
      x: (width - textWidth) / 2 + prefixWidth + (textWidth - prefixWidth) / 2,
      y: textY
    };

    const image = maskContext.getImageData(0, 0, mask.width, mask.height);
    const prefixPoints = [];
    const numberPoints = [];
    const numberLeft = (width - textWidth) / 2 + prefixWidth;
    for (let y = 0; y < mask.height; y += 3) {
      for (let x = 0; x < mask.width; x += 3) {
        if (image.data[(y * mask.width + x) * 4 + 3] > 100) {
          (x < numberLeft ? prefixPoints : numberPoints).push({ x, y });
        }
      }
    }
    if (prefixPoints.length === 0 || numberPoints.length === 0) {
      throw new Error("Could not generate the particle text.");
    }
    if (numberParticleStart === null) {
      numberParticleStart = Math.round(
        particles.length * prefixPoints.length / (prefixPoints.length + numberPoints.length)
      );
    }
    return particles.map((_, index) => {
      const isNumber = index >= numberParticleStart;
      const points = isNumber ? numberPoints : prefixPoints;
      const start = isNumber ? numberParticleStart : 0;
      const count = isNumber ? particles.length - numberParticleStart : numberParticleStart;
      return points[Math.floor((index - start) * points.length / count)];
    });
  }

  function render(now) {
    context.clearRect(0, 0, width, height);
    let gatherProgress = 0;
    if (mode === "gathering") {
      gatherProgress = Math.min(1, (now - gatherStartedAt) / uploadDuration);
      const eased = 1 - (1 - gatherProgress) ** 3;
      for (let index = 0; index < particles.length; index += 1) {
        const particle = particles[index];
        particle.x = particle.startX + (targets[index].x - particle.startX) * eased;
        particle.y = particle.startY + (targets[index].y - particle.startY) * eased;
      }
      progressFill.style.width = `${gatherProgress * 100}%`;
      progressLabel.textContent = `上传进度：${Math.floor(gatherProgress * 100)}%`;
      if (gatherProgress === 1) {
        mode = "gathered";
        const complete = gatherComplete;
        gatherComplete = null;
        complete();
      }
    } else if (mode === "drifting" || mode === "white") {
      for (const particle of particles) {
        particle.x = (particle.x + particle.vx + width) % width;
        particle.y = (particle.y + particle.vy + height) % height;
      }
    }

    const isText = mode === "gathering" || mode === "gathered" || mode === "impact";
    const textBlend = mode === "gathering" ? gatherProgress : (isText ? 1 : 0);
    context.shadowColor = isText ? "#ffca45" : "transparent";
    context.shadowBlur = isText ? 7 * textBlend : 0;
    for (const particle of particles) {
      const alpha = particle.alpha + (0.85 - particle.alpha) * textBlend;
      const lightness = mode === "white" ? 48 : 75 - 10 * textBlend;
      const hue = particle.hue + (45 - particle.hue) * textBlend;
      const radius = particle.radius + (1.7 - particle.radius) * textBlend;
      context.fillStyle = `hsla(${hue}, 95%, ${lightness}%, ${alpha})`;
      context.beginPath();
      context.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
      context.fill();
    }
    context.shadowBlur = 0;
    window.requestAnimationFrame(render);
  }

  function wait(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  function animateParticles(duration, update) {
    return new Promise((resolve) => {
      let start = null;
      function frame(now) {
        if (start === null) {
          start = now;
        }
        const progress = Math.min(1, (now - start) / duration);
        update(progress);
        if (progress < 1) {
          window.requestAnimationFrame(frame);
        } else {
          resolve();
        }
      }
      window.requestAnimationFrame(frame);
    });
  }

  async function scatterAndRegather() {
    mode = "impact";
    const starts = particles.map((particle) => ({ x: particle.x, y: particle.y }));
    const scatter = particles.map((particle, index) => {
      if (index < numberParticleStart) {
        return null;
      }
      const angle = Math.random() * Math.PI * 2;
      const distance = 25 + Math.random() * Math.min(100, width * 0.15);
      return { x: particle.x + Math.cos(angle) * distance, y: particle.y + Math.sin(angle) * distance };
    });
    await animateParticles(550, (progress) => {
      const eased = 1 - (1 - progress) ** 3;
      particles.forEach((particle, index) => {
        if (scatter[index]) {
          particle.x = starts[index].x + (scatter[index].x - starts[index].x) * eased;
          particle.y = starts[index].y + (scatter[index].y - starts[index].y) * eased;
        }
      });
    });

    const previousTextLeft = textLeft;
    gatheredNumber = "1000";
    targets = makeTextTargets(gatheredNumber);
    const prefixShift = textLeft - previousTextLeft;
    const scattered = particles.map((particle) => ({ x: particle.x, y: particle.y }));
    await animateParticles(1300, (progress) => {
      const eased = progress * progress * (3 - 2 * progress);
      particles.forEach((particle, index) => {
        if (index < numberParticleStart) {
          particle.x = scattered[index].x + prefixShift * eased;
        } else {
          particle.x = scattered[index].x + (targets[index].x - scattered[index].x) * eased;
          particle.y = scattered[index].y + (targets[index].y - scattered[index].y) * eased;
        }
      });
    });
    mode = "gathered";
  }

  function setReady() {
    centerPanel();
    ritual.classList.add("is-ready");
    scroll.setAttribute("aria-hidden", "true");
    status.setAttribute("aria-hidden", "true");
  }

  async function playUploadAnimation() {
    const currentOffset = Number.parseFloat(panel.style.getPropertyValue("--ritual-center-offset")) || 0;
    const waveBeforeMove = waveformFrame.getBoundingClientRect();
    const upwardDistance = Math.max(0, Math.min(height * 0.16, waveBeforeMove.top - 24));
    panel.style.setProperty("--ritual-center-offset", `${currentOffset - upwardDistance}px`);
    await wait(900);

    const waveBounds = waveformFrame.getBoundingClientRect();
    const buttonBounds = button.getBoundingClientRect();
    const orb = document.createElement("div");
    orb.className = "ritual-orb";
    orb.style.left = `${waveBounds.left + waveBounds.width / 2}px`;
    orb.style.top = `${waveBounds.top + waveBounds.height / 2}px`;
    orb.setAttribute("aria-hidden", "true");

    const progress = document.createElement("div");
    progress.className = "ritual-upload";
    progress.style.left = `${buttonBounds.left + buttonBounds.width / 2}px`;
    progress.style.top = `${buttonBounds.top}px`;
    progress.style.width = `${buttonBounds.width}px`;
    progress.style.height = `${buttonBounds.height}px`;
    progress.innerHTML = '<div class="ritual-upload__track"><div class="ritual-upload__fill"></div><span class="ritual-upload__button-label">上传录音</span></div><p class="ritual-upload__label">上传进度：0%</p>';
    progressFill = progress.querySelector(".ritual-upload__fill");
    progressLabel = progress.querySelector(".ritual-upload__label");
    document.body.append(orb, progress);

    targets = makeTextTargets("999");
    for (const particle of particles) {
      particle.startX = particle.x;
      particle.startY = particle.y;
    }
    ritual.classList.add("is-uploading");
    button.disabled = true;
    button.setAttribute("aria-hidden", "true");

    await new Promise((resolve) => window.requestAnimationFrame((now) => {
      orb.classList.add("is-visible");
      progress.classList.add("is-active");
      progress.style.width = `${Math.min(480, width - 32)}px`;
      gatherStartedAt = now;
      gatherComplete = resolve;
      mode = "gathering";
    }));

    announcement.textContent = "已凝聚的声音：999";
    progress.style.opacity = "0";
    const orbBounds = orb.getBoundingClientRect();
    const x = targetNumberPosition.x - (orbBounds.left + orbBounds.width / 2);
    const y = targetNumberPosition.y - (orbBounds.top + orbBounds.height / 2);
    await orb.animate([
      { transform: "translate(0, 0) scale(1)", offset: 0, easing: "ease-out" },
      { transform: "translate(0, -42px) scale(1.25)", offset: 0.65, easing: "cubic-bezier(0.55, 0, 1, 0.45)" },
      { transform: `translate(${x}px, ${y}px) scale(0.55)`, offset: 1 }
    ], { duration: 1300, fill: "forwards" }).finished;

    orb.style.opacity = "0";
    await scatterAndRegather();
    announcement.textContent = "已凝聚的声音：1000";
    await wait(900);
    ritual.style.opacity = "0";
    whiteout.style.opacity = "1";
    await wait(2000);
    for (const particle of particles) {
      Object.assign(particle, makeParticle());
    }
    mode = "white";
    canvas.classList.add("is-white");
    finale.classList.add("is-first-visible");
    finale.querySelector(".ritual-finale__first").removeAttribute("aria-hidden");
    try {
      window.localStorage.setItem(completionStorageKey, "true");
    } catch (error) {
      console.error("Could not save the fake-ending completion state.", error);
      announcement.textContent = "通关状态保存失败，请检查浏览器存储设置。";
    }
    await wait(3000);
    finale.classList.add("is-second-visible");
    const secondFinaleLine = finale.querySelector(".ritual-finale__second");
    secondFinaleLine.removeAttribute("aria-hidden");
    orb.remove();
    progress.remove();
  }

  async function startUpload(audioBuffer) {
    const audioContext = new AudioContext();
    try {
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.addEventListener("ended", () => {
        if (audioContext.state !== "closed") {
          audioContext.close().catch((error) => {
            console.error("Could not close the playback audio context.", error);
          });
        }
      }, { once: true });
      source.start();
      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }
      uploadDuration = audioBuffer.duration * 1000;
      await playUploadAnimation();
    } catch (error) {
      if (audioContext.state !== "closed") {
        await audioContext.close();
      }
      throw error;
    }
  }

  resize();
  for (let index = 0; index < particleCount; index += 1) {
    particles.push(makeParticle());
  }
  window.addEventListener("resize", resize);
  window.requestAnimationFrame(render);
  window.RitualAnimation = { setReady, startUpload };
})();

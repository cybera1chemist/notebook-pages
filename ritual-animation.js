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
  const particleCount = 1300;
  const uploadDuration = 3000;
  const particles = [];
  let width = 0;
  let height = 0;
  let mode = "drifting";
  let gatherStartedAt = 0;
  let targets = [];
  let gatheredNumber = "999";
  let progressFill = null;
  let progressLabel = null;
  let gatherComplete = null;
  let targetNumberPosition = { x: 0, y: 0 };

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
    if (mode === "gathering" || mode === "gathered") {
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
    let fontSize = Math.min(42, Math.max(20, width / 12));
    maskContext.font = `600 ${fontSize}px "Microsoft YaHei", sans-serif`;
    if (maskContext.measureText(text).width > width - 32) {
      fontSize *= (width - 32) / maskContext.measureText(text).width;
      maskContext.font = `600 ${fontSize}px "Microsoft YaHei", sans-serif`;
    }
    const textWidth = maskContext.measureText(text).width;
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
    const points = [];
    for (let y = 0; y < mask.height; y += 3) {
      for (let x = 0; x < mask.width; x += 3) {
        if (image.data[(y * mask.width + x) * 4 + 3] > 100) {
          points.push({ x, y });
        }
      }
    }
    if (points.length === 0) {
      throw new Error("Could not generate the particle text.");
    }
    return particles.map((_, index) =>
      points[Math.floor(index * points.length / particles.length)]
    );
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

    for (const particle of particles) {
      const isText = mode === "gathering" || mode === "gathered";
      const alpha = isText ? particle.alpha + 0.35 : particle.alpha;
      const lightness = mode === "white" ? 48 : 75;
      context.fillStyle = `hsla(${particle.hue}, 85%, ${lightness}%, ${alpha})`;
      context.beginPath();
      context.arc(particle.x, particle.y, isText ? 1.5 : particle.radius, 0, Math.PI * 2);
      context.fill();
    }
    window.requestAnimationFrame(render);
  }

  function wait(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  function setReady() {
    centerPanel();
    ritual.classList.add("is-ready");
    scroll.setAttribute("aria-hidden", "true");
    status.setAttribute("aria-hidden", "true");
  }

  async function startUpload() {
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
      { transform: "translate(0, 0) scale(1)", offset: 0 },
      { transform: "translate(0, -30px) scale(1)", offset: 0.3 },
      { transform: `translate(${x}px, ${y}px) scale(0.35)`, offset: 1 }
    ], { duration: 1300, easing: "ease-in-out", fill: "forwards" }).finished;

    gatheredNumber = "1000";
    targets = makeTextTargets(gatheredNumber);
    particles.forEach((particle, index) => {
      particle.x = targets[index].x;
      particle.y = targets[index].y;
    });
    announcement.textContent = "已凝聚的声音：1000";
    orb.style.opacity = "0";
    await wait(900);
    ritual.style.opacity = "0";
    whiteout.style.opacity = "1";
    await wait(2000);
    for (const particle of particles) {
      Object.assign(particle, makeParticle());
    }
    mode = "white";
    finale.classList.add("is-first-visible");
    finale.querySelector(".ritual-finale__first").removeAttribute("aria-hidden");
    await wait(1200);
    finale.classList.add("is-second-visible");
    finale.querySelector(".ritual-finale__second").removeAttribute("aria-hidden");
    orb.remove();
    progress.remove();
  }

  resize();
  for (let index = 0; index < particleCount; index += 1) {
    particles.push(makeParticle());
  }
  window.addEventListener("resize", resize);
  window.requestAnimationFrame(render);
  window.RitualAnimation = { setReady, startUpload };
})();

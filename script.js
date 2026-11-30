const pageElement = document.querySelector("#notebook-page");
const pageContent = document.querySelector("#page-content");
const pageCount = document.querySelector("#page-count");
const previousButton = document.querySelector("#previous-page");
const nextButton = document.querySelector("#next-page");
const translationDialog = document.querySelector("#translation-dialog");
const translationForm = document.querySelector("#translation-form");
const translationInput = document.querySelector("#translation-input");
const translationError = document.querySelector("#translation-error");
const cancelTranslationButton = document.querySelector("#cancel-translation");
const statusMessage = document.querySelector("#status-message");
const helpToggle = document.querySelector("#help-toggle");
const helpContent = document.querySelector("#help-content");
const validateButton = document.querySelector("#validate-button");
const validationTooltip = document.querySelector("#validation-tooltip");
const validationDialog = document.querySelector("#validation-dialog");
const validationProgressView = document.querySelector("#validation-progress-view");
const validationProgressMessage = document.querySelector("#validation-progress-message");
const validationProgress = document.querySelector("#validation-progress");
const validationResultView = document.querySelector("#validation-result-view");
const validationResultTitle = document.querySelector("#validation-result-title");
const validationResultMessage = document.querySelector("#validation-result-message");
const validationResultPrevious = document.querySelector("#validation-result-previous");
const validationResultAction = document.querySelector("#validation-result-action");
const translationsStorageKey = "palandu-notebook-translations";
const pages = [
  [
    {
      className: "page-one-opening",
      lines: [
        "🝓♊︎♒︎",
        "♉︎♄🜄☉♉︎🜚🜄♃♊︎🜪🜄",
        "♉︎♇🜄☉♉︎♄🜄♃♊︎🜤🜄",
        "♉︎🜚🜄☉♉︎♇🜄♃♊︎🜥🜄"
      ]
    },
    {
      className: "page-one-success",
      lines: ["🝓⊞  ☿☆"]
    },
    {
      className: "page-one-notes",
      lines: [
        "🝓♊︎♓︎",
        "♉︎⚲◑◎◇",
        "☿◐⚲🜤🜄",
        "⚲Ω♃◎Ω",
        "☿⊟  ⚲✧",
        "⚲↶◐☿≌  ☿✻"
      ]
    }
  ],
  [
    {
      className: "page-two-equations",
      lines: [
        "♏︎♎︎ ☉ ♊︎♍︎ ♃ ♑︎♓︎",
        "♒︎♋︎ ☽ ♌︎♎︎ ♃ ♍︎♑︎"
      ]
    },
    {
      className: "page-two-notes",
      lines: [
        "🝓♌︎♋︎",
        "♉︎○⚲◇₴  ○⚲✻",
        "☿◐○⚲🜥🜄",
        "○⚲↶≌  ○⚲◐☿🜤☢",
        "☿↡☢  ☿↟≌",
        "○⚲↟☿",
        "☿↶✧  ☿☆"
      ]
    }
  ]
];

let currentPage = 0;
let activeSymbol = null;
let editingSymbol = null;
let translatedView = false;
let translations = Object.create(null);
let statusTimeout;
let validationTimeout = null;
let validationFrame = null;
let validationMessageInterval = null;
let validationResultStep = "checking";
let validationMessageIndex = 0;
const validationMessages = [
  "正在初始化校验程序……",
  "正在调用符号匹配算法，对照相同符号在不同残页中的译法……",
  "正在检查具有多种有效释义的符号，排查可能存在的释义歧义……",
  "正在进行交叉校验，检查当前破译结果是否符合已确认的语言规律……",
  "正在执行最终一致性检查……"
];
const validationStoryPageOne =
  "终于，距离我们摧毁帕拉恩度的阴谋只有一步之遥了！\n" +
  "此前，炼金术师们经历了漫长艰难的工作，终于探索出了世界净化反转仪式的大部分条件。\n" +
  "然而，仪式的其中一项条件却难倒了我们：\n\n" +
  "一千人饱含感情地朗诵忏悔诗，他们的声音需同时在仪式场地响起\n\n" +
  "参与了反抗帕拉恩度计划的炼金术师，加起来一共只有不到二十人。更何况，就算真的凑齐了那么多人，我们也不可能偷偷地布置那么大的仪式场地。\n" +
  "于是，我们想出了另辟蹊径的办法。那就是：\n" +
  "以网络为媒介，向成千上万的人发出我们的呼唤！";
const validationStoryPageTwo =
  "纵然这些陌生人们身处世界不同的地方，离仪式场地十分遥远，\n" +
  "但我们却可以通过收集大家念诵忏悔诗的录音，并在仪式场地同时播放，来完成反转仪式，守护这个世界！\n" +
  "在初代炼金术师所处的那个年代，要完成这样的大型仪式是极其困难的，当他在笔记上亲笔写下那首忏悔诗时，一定不会想到，在千百年后，会有人通过这样的方式完成仪式。\n" +
  "陌生人，请继续吧！凝聚的力量，连时光都能超越！\n";

function showStatus(message, persistent = false) {
  statusMessage.textContent = message;
  statusMessage.classList.add("is-visible");
  window.clearTimeout(statusTimeout);
  if (!persistent) {
    statusTimeout = window.setTimeout(() => {
      statusMessage.classList.remove("is-visible");
    }, 2400);
  }
}

try {
  const savedTranslations = window.localStorage.getItem(translationsStorageKey);
  if (savedTranslations) {
    const parsedTranslations = JSON.parse(savedTranslations);
    if (
      parsedTranslations === null
      || typeof parsedTranslations !== "object"
      || Array.isArray(parsedTranslations)
    ) {
      throw new TypeError("Saved notebook translations must be an object.");
    }
    translations = Object.assign(Object.create(null), parsedTranslations);
  }
} catch (error) {
  showStatus("无法读取已保存的译文。", true);
  console.error("Could not load notebook translations.", error);
}

function splitSymbols(text) {
  const symbols = [];
  for (const character of Array.from(text)) {
    if (
      (character === "\uFE0E" || character === "\uFE0F")
      && symbols.length > 0
    ) {
      symbols[symbols.length - 1] += character;
    } else {
      symbols.push(character);
    }
  }
  return symbols;
}

const notebookSymbols = new Set(
  pages.flatMap((page) => page.flatMap((block) =>
    block.lines.flatMap((line) => splitSymbols(line))
  )).filter((symbol) => !/\s/u.test(symbol))
);

function updateValidationControl() {
  const missingSymbols = Array.from(notebookSymbols).filter((symbol) =>
    typeof translations[symbol] !== "string" || !translations[symbol].trim()
  );
  validateButton.disabled = missingSymbols.length > 0;
  validationTooltip.textContent = missingSymbols.length
    ? `还有这些符号未破译：${missingSymbols.join("、")}`
    : "";
  validationTooltip.hidden = missingSymbols.length === 0;
}

function findIncorrectTranslations() {
  const cipherByPlaintext = window.PalanduDatabase
    && window.PalanduDatabase.cipherByPlaintext;
  if (!(cipherByPlaintext instanceof Map)) {
    throw new TypeError("Cipher database is unavailable.");
  }

  const knownSymbols = new Set(cipherByPlaintext.values());
  const unmappedSymbols = Array.from(notebookSymbols).filter(
    (symbol) => !knownSymbols.has(symbol)
  );
  if (unmappedSymbols.length > 0) {
    throw new Error(`Cipher database has no entries for: ${unmappedSymbols.join(", ")}`);
  }

  return Array.from(notebookSymbols).filter((symbol) => {
    const answer = translations[symbol].trim().normalize("NFC").toLowerCase();
    return cipherByPlaintext.get(answer) !== symbol;
  });
}

function renderLine(text, parent, index) {
  const line = document.createElement("div");
  line.className = `note-line note-line--${index + 1}`;

  for (const symbol of splitSymbols(text)) {
    if (/\s/u.test(symbol)) {
      line.append(document.createTextNode(symbol));
      continue;
    }

    const token = document.createElement("button");
    token.className = "symbol";
    token.type = "button";
    token.dataset.symbol = symbol;
    token.setAttribute("aria-label", `符号 ${symbol}，点击添加或修改译文`);
    const translation = translations[symbol];
    const isShowingTranslation = translatedView && Boolean(translation);
    token.textContent = isShowingTranslation ? translation : symbol;
    if (
      isShowingTranslation
      && typeof translation === "string"
      && /\p{Script=Han}/u.test(translation)
    ) {
      token.classList.add("symbol--chinese-translation");
    }
    if (translations[symbol] && !translatedView) {
      token.dataset.tooltip = translations[symbol];
    }
    line.append(token);
  }

  parent.append(line);
}

function renderPage() {
  pageElement.dataset.page = String(currentPage + 1);
  pageElement.setAttribute("aria-label", `笔记第 ${currentPage + 1} 页`);
  pageCount.textContent = `${currentPage + 1}/${pages.length}`;
  previousButton.hidden = currentPage === 0;
  nextButton.hidden = currentPage === pages.length - 1;
  pageContent.replaceChildren();

  for (const blockData of pages[currentPage]) {
    const block = document.createElement("div");
    block.className = `text-block ${blockData.className}`;
    blockData.lines.forEach((line, index) => renderLine(line, block, index));
    pageContent.append(block);
  }

  updateHighlights();
  updateValidationControl();
}

function updateHighlights() {
  for (const token of pageContent.querySelectorAll(".symbol")) {
    token.classList.toggle(
      "is-highlighted",
      activeSymbol !== null && token.dataset.symbol === activeSymbol
    );
  }
}

function setPage(pageIndex) {
  if (pageIndex < 0 || pageIndex >= pages.length || pageIndex === currentPage) {
    return;
  }
  currentPage = pageIndex;
  activeSymbol = null;
  renderPage();
}

pageContent.addEventListener("pointerover", (event) => {
  const token = event.target.closest(".symbol");
  if (token && pageContent.contains(token)) {
    activeSymbol = token.dataset.symbol;
    updateHighlights();
  }
});

pageContent.addEventListener("pointerout", (event) => {
  const token = event.target.closest(".symbol");
  if (!token || !pageContent.contains(token)) {
    return;
  }

  const relatedToken = event.relatedTarget instanceof Element
    ? event.relatedTarget.closest(".symbol")
    : null;
  activeSymbol = relatedToken && pageContent.contains(relatedToken)
    ? relatedToken.dataset.symbol
    : null;
  updateHighlights();
});

pageContent.addEventListener("pointerleave", () => {
  activeSymbol = null;
  updateHighlights();
});

pageContent.addEventListener("click", (event) => {
  const token = event.target.closest(".symbol");
  if (!token) {
    return;
  }
  editingSymbol = token.dataset.symbol;
  translationInput.value = translations[editingSymbol] || "";
  translationInput.setCustomValidity("");
  translationError.textContent = "";
  translationDialog.showModal();
  translationInput.focus();
});

translationForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const translation = translationInput.value.trim();
  if (!translation) {
    translationInput.setCustomValidity("请输入译文。");
    translationInput.reportValidity();
    return;
  }

  const updatedTranslations = Object.assign(Object.create(null), translations, {
    [editingSymbol]: translation
  });
  try {
    window.localStorage.setItem(
      translationsStorageKey,
      JSON.stringify(updatedTranslations)
    );
  } catch (error) {
    translationError.textContent = "无法保存译文，请检查浏览器存储设置。";
    console.error("Could not save notebook translations.", error);
    return;
  }

  translations = updatedTranslations;
  translationDialog.close();
  renderPage();
});

cancelTranslationButton.addEventListener("click", () => {
  translationDialog.close();
});

helpToggle.addEventListener("click", () => {
  const isOpen = helpToggle.getAttribute("aria-expanded") === "true";
  helpToggle.setAttribute("aria-expanded", String(!isOpen));
  helpToggle.setAttribute("aria-label", isOpen ? "显示操作提示" : "隐藏操作提示");
  helpContent.hidden = isOpen;
});

function showValidationResult(incorrectSymbols) {
  validationProgressView.hidden = true;
  validationResultView.hidden = false;
  validationDialog.classList.remove("is-checking");
  validationResultMessage.classList.remove("is-story-page");

  if (incorrectSymbols.length === 0) {
    validationResultStep = "correct";
    validationResultTitle.hidden = true;
    validationDialog.setAttribute("aria-labelledby", "validation-result-message");
    validationResultPrevious.hidden = true;
    validationResultMessage.textContent = "所有符号都已正确破译。";
    validationResultAction.textContent = "继续";
  } else {
    validationResultStep = "incorrect";
    validationResultTitle.hidden = false;
    validationResultPrevious.hidden = true;
    validationDialog.setAttribute("aria-labelledby", "validation-result-title");
    validationResultTitle.textContent = "破译有错误";
    validationResultMessage.textContent = "请修改译文后重新验证。";
    validationResultAction.textContent = "返回修改";
  }
}

function showValidationStoryPageOne() {
  validationResultStep = "story-one";
  validationResultTitle.hidden = true;
  validationDialog.setAttribute("aria-labelledby", "validation-result-message");
  validationResultMessage.classList.add("is-story-page");
  validationResultMessage.textContent = validationStoryPageOne;
  validationResultPrevious.hidden = true;
  validationResultAction.textContent = "下一页";
}

function showValidationStoryPageTwo() {
  validationResultStep = "story-two";
  validationResultTitle.hidden = true;
  validationDialog.setAttribute("aria-labelledby", "validation-result-message");
  validationResultMessage.classList.add("is-story-page");
  validationResultMessage.replaceChildren(
    document.createTextNode(`${validationStoryPageTwo}\n`)
  );
  const closingLine = document.createElement("span");
  closingLine.className = "validation-story-closing";
  closingLine.textContent = "希 望 长 存\n";
  validationResultMessage.append(closingLine);
  validationResultPrevious.hidden = false;
  validationResultAction.textContent = "前往念诵忏悔诗";
}

function clearValidationProgress() {
  if (validationTimeout !== null) {
    window.clearTimeout(validationTimeout);
    validationTimeout = null;
  }
  if (validationFrame !== null) {
    window.cancelAnimationFrame(validationFrame);
    validationFrame = null;
  }
  if (validationMessageInterval !== null) {
    window.clearInterval(validationMessageInterval);
    validationMessageInterval = null;
  }
}

function updateValidationProgress(startTime) {
  const elapsed = window.performance.now() - startTime;
  validationProgress.value = Math.min((elapsed / 2500) * 100, 100);
  if (elapsed < 2500 && validationDialog.open) {
    validationFrame = window.requestAnimationFrame(() => {
      updateValidationProgress(startTime);
    });
  } else {
    validationFrame = null;
  }
}

validateButton.addEventListener("click", () => {
  let incorrectSymbols;
  try {
    incorrectSymbols = findIncorrectTranslations();
  } catch (error) {
    showStatus("无法验证译文，请检查解密词库。", true);
    console.error("Could not validate notebook translations.", error);
    return;
  }

  validationProgress.value = 0;
  validationProgressView.hidden = false;
  validationResultView.hidden = true;
  validationDialog.classList.add("is-checking");
  validationDialog.setAttribute("aria-labelledby", "validation-title");
  validationResultStep = "checking";
  validationMessageIndex = 0;
  validationProgressMessage.textContent = validationMessages[validationMessageIndex];
  validationDialog.showModal();

  const startTime = window.performance.now();
  validationFrame = window.requestAnimationFrame(() => {
    updateValidationProgress(startTime);
  });
  validationMessageInterval = window.setInterval(() => {
    if (validationMessageIndex >= validationMessages.length - 1) {
      window.clearInterval(validationMessageInterval);
      validationMessageInterval = null;
      return;
    }
    validationMessageIndex += 1;
    validationProgressMessage.textContent = validationMessages[validationMessageIndex];
  }, 500);
  validationTimeout = window.setTimeout(() => {
    clearValidationProgress();
    validationProgress.value = 100;
    showValidationResult(incorrectSymbols);
  }, 2500);
});

validationResultAction.addEventListener("click", () => {
  if (validationResultStep === "correct") {
    showValidationStoryPageOne();
    return;
  }
  if (validationResultStep === "story-one") {
    showValidationStoryPageTwo();
    return;
  }
  if (validationResultStep === "story-two") {
    window.location.href = "ritual.html";
    return;
  }
  validationDialog.close();
});

validationResultPrevious.addEventListener("click", () => {
  if (validationResultStep === "story-two") {
    showValidationStoryPageOne();
  }
});

validationDialog.addEventListener("close", clearValidationProgress);

previousButton.addEventListener("click", () => setPage(currentPage - 1));
nextButton.addEventListener("click", () => setPage(currentPage + 1));

document.addEventListener("keydown", (event) => {
  if (
    event.key === "Tab"
    && !translationDialog.open
    && !event.altKey
    && !event.ctrlKey
    && !event.metaKey
  ) {
    event.preventDefault();
    translatedView = !translatedView;
    renderPage();
  }
});

renderPage();
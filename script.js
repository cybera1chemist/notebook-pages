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
        "○⚲↶≌  ○⚲◐☿☢",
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
    token.textContent = translatedView && translations[symbol]
      ? translations[symbol]
      : symbol;
    if (translations[symbol]) {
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

pageContent.addEventListener("pointerleave", () => {
  activeSymbol = null;
  updateHighlights();
});

pageContent.addEventListener("focusin", (event) => {
  const token = event.target.closest(".symbol");
  if (token) {
    activeSymbol = token.dataset.symbol;
    updateHighlights();
  }
});

pageContent.addEventListener("focusout", (event) => {
  if (!pageContent.contains(event.relatedTarget)) {
    activeSymbol = null;
    updateHighlights();
  }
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
  showStatus("译文已保存。");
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
    showStatus(translatedView ? "译文视图" : "原文视图");
  }
});

renderPage();
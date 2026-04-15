const expressionLine = document.getElementById("expressionLine");
const resultLine = document.getElementById("resultLine");
const historyList = document.getElementById("historyList");
const clearHistoryButton = document.getElementById("clearHistoryButton");
const copyResultButton = document.getElementById("copyResultButton");
const copyFeedback = document.getElementById("copyFeedback");

const STORAGE_KEY = "daily-calculator-history";
const MAX_HISTORY_ITEMS = 10;
const resultFormatter = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 12,
});

const state = {
  expression: "",
  result: "0",
  history: loadHistory(),
  lastValue: "0",
  justCalculated: false,
};

render();

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");

  if (!button) {
    return;
  }

  const { action, value } = button.dataset;

  if (button.id === "clearHistoryButton") {
    state.history = [];
    persistHistory();
    renderHistory();
    copyFeedback.textContent = "تم مسح سجل العمليات.";
    return;
  }

  if (button.id === "copyResultButton") {
    copyLastResult();
    return;
  }

  if (action === "clear") {
    clearExpression();
    return;
  }

  if (action === "backspace") {
    backspace();
    return;
  }

  if (action === "calculate") {
    calculate();
    return;
  }

  if (value) {
    appendToken(value);
  }
});

document.addEventListener("keydown", (event) => {
  const allowedKeys = "0123456789+-*/().%";

  if (allowedKeys.includes(event.key)) {
    event.preventDefault();
    appendToken(event.key);
    return;
  }

  if (event.key === "Enter" || event.key === "=") {
    event.preventDefault();
    calculate();
    return;
  }

  if (event.key === "Backspace") {
    event.preventDefault();
    backspace();
    return;
  }

  if (event.key === "Delete" || event.key.toLowerCase() === "c") {
    event.preventDefault();
    clearExpression();
  }
});

function appendToken(token) {
  if (state.justCalculated && /[0-9.(]/.test(token)) {
    state.expression = "";
  }

  if (state.justCalculated && /[+\-*/%)]/.test(token)) {
    state.expression = state.lastValue;
  }

  if (token === ".") {
    appendDecimal();
    return;
  }

  if (token === "%" && !canAppendPercent(state.expression)) {
    return;
  }

  if (/[+\-*/]/.test(token) && !canAppendOperator(state.expression, token)) {
    return;
  }

  if (token === ")" && !canAppendClosingParen(state.expression)) {
    return;
  }

  if (token === "(" && canInsertImplicitMultiplyBeforeParen(state.expression)) {
    state.expression += "*";
  }

  if (/[0-9]/.test(token) && canInsertImplicitMultiplyBeforeNumber(state.expression)) {
    state.expression += "*";
  }

  state.expression += token;
  state.justCalculated = false;
  updatePreview();
  render();
}

function clearExpression() {
  state.expression = "";
  state.result = "0";
  state.justCalculated = false;
  copyFeedback.textContent = "تمت إعادة تعيين الحاسبة.";
  render();
}

function backspace() {
  if (!state.expression) {
    return;
  }

  state.expression = state.expression.slice(0, -1);
  state.justCalculated = false;
  updatePreview();
  render();
}

function calculate() {
  if (!state.expression) {
    return;
  }

  try {
    const value = evaluateExpression(state.expression);
    const formatted = formatResult(value);

    state.result = formatted;
    state.lastValue = formatted;
    state.justCalculated = true;
    addHistoryEntry(state.expression, formatted);
    copyFeedback.textContent = "تم حساب العملية وحفظها في السجل.";
    render();
  } catch (error) {
    state.result = "خطأ";
    state.justCalculated = false;
    copyFeedback.textContent = error.message;
    render();
  }
}

function updatePreview() {
  if (!state.expression) {
    state.result = "0";
    return;
  }

  try {
    const value = evaluateExpression(state.expression);
    state.result = formatResult(value);
  } catch {
    state.result = "...";
  }
}

function addHistoryEntry(expression, result) {
  const entry = {
    expression,
    result,
  };

  state.history.unshift(entry);
  state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
  persistHistory();
  renderHistory();
}

function render() {
  expressionLine.textContent = formatExpressionForDisplay(state.expression || "0");
  resultLine.textContent = state.result;
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";

  if (!state.history.length) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "لا توجد عمليات بعد.";
    historyList.appendChild(empty);
    return;
  }

  state.history.forEach((entry) => {
    const item = document.createElement("li");
    item.className = "history-item";

    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener("click", () => {
      state.expression = entry.result;
      state.result = entry.result;
      state.lastValue = entry.result;
      state.justCalculated = true;
      copyFeedback.textContent = "تمت إعادة آخر نتيجة إلى الشاشة.";
      render();
    });

    const expression = document.createElement("span");
    expression.className = "history-expression";
    expression.textContent = formatExpressionForDisplay(entry.expression);

    const result = document.createElement("span");
    result.className = "history-result";
    result.textContent = entry.result;

    button.append(expression, result);
    item.appendChild(button);
    historyList.appendChild(item);
  });
}

async function copyLastResult() {
  try {
    await navigator.clipboard.writeText(state.result);
    copyFeedback.textContent = "تم نسخ النتيجة الحالية.";
  } catch {
    copyFeedback.textContent = "المتصفح منع النسخ التلقائي. انسخها يدويًا.";
  }
}

function loadHistory() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function persistHistory() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history));
}

function canAppendDecimal(expression) {
  if (!expression || /[+\-*/(]$/.test(expression)) {
    return true;
  }

  if (/[\)%]$/.test(expression)) {
    return false;
  }

  const segment = getCurrentNumberSegment(expression);
  return !segment.includes(".");
}

function canAppendPercent(expression) {
  return /(\d|\))$/.test(expression);
}

function canAppendOperator(expression, operator) {
  if (!expression) {
    return operator === "-";
  }

  const lastChar = expression.at(-1);

  if (lastChar === "(") {
    return operator === "-";
  }

  if (/[+\-*/.(]/.test(lastChar)) {
    return false;
  }

  return true;
}

function canAppendClosingParen(expression) {
  const opens = (expression.match(/\(/g) || []).length;
  const closes = (expression.match(/\)/g) || []).length;

  if (opens <= closes) {
    return false;
  }

  return /(\d|\)|%)$/.test(expression);
}

function canInsertImplicitMultiplyBeforeParen(expression) {
  return /(\d|\)|%)$/.test(expression);
}

function canInsertImplicitMultiplyBeforeNumber(expression) {
  return /(\)|%)$/.test(expression);
}

function getCurrentNumberSegment(expression) {
  const match = expression.match(/(\d+\.?\d*|\.\d*)$/);
  return match ? match[0] : "";
}

function appendDecimal() {
  if (!canAppendDecimal(state.expression)) {
    return;
  }

  if (!state.expression || /[+\-*/(]$/.test(state.expression)) {
    state.expression += "0.";
  } else {
    state.expression += ".";
  }

  state.justCalculated = false;
  updatePreview();
  render();
}

function formatExpressionForDisplay(expression) {
  return expression.replace(/\*/g, "×").replace(/\//g, "÷");
}

function evaluateExpression(expression) {
  const tokens = tokenize(expression);
  const rpn = toRpn(tokens);
  return evaluateRpn(rpn);
}

function tokenize(expression) {
  const tokens = [];
  let currentNumber = "";

  for (const char of expression) {
    if (/\d|\./.test(char)) {
      currentNumber += char;
      continue;
    }

    if (currentNumber) {
      validateNumber(currentNumber);
      tokens.push(currentNumber);
      currentNumber = "";
    }

    if ("+-*/()%".includes(char)) {
      tokens.push(char);
      continue;
    }

    throw new Error("يوجد رمز غير صالح في المعادلة.");
  }

  if (currentNumber) {
    validateNumber(currentNumber);
    tokens.push(currentNumber);
  }

  return tokens;
}

function validateNumber(numberText) {
  const dots = numberText.split(".").length - 1;
  if (dots > 1 || numberText === ".") {
    throw new Error("تنسيق الرقم غير صحيح.");
  }
}

function toRpn(tokens) {
  const output = [];
  const operators = [];
  let previousType = "start";

  tokens.forEach((token) => {
    if (isNumber(token)) {
      output.push(token);
      previousType = "number";
      return;
    }

    if (token === "(") {
      operators.push(token);
      previousType = "open";
      return;
    }

    if (token === ")") {
      while (operators.length && operators.at(-1) !== "(") {
        output.push(operators.pop());
      }

      if (!operators.length) {
        throw new Error("الأقواس غير متوازنة.");
      }

      operators.pop();
      previousType = "close";
      return;
    }

    if (token === "%") {
      if (!["number", "close"].includes(previousType)) {
        throw new Error("استخدم % بعد رقم أو قوس مغلق.");
      }

      output.push(token);
      previousType = "percent";
      return;
    }

    let operator = token;
    if (operator === "-" && ["start", "open", "operator"].includes(previousType)) {
      operator = "u-";
    }

    if (!["number", "close", "percent"].includes(previousType) && operator !== "u-") {
      throw new Error("المعادلة غير مكتملة.");
    }

    while (
      operators.length &&
      operators.at(-1) !== "(" &&
      shouldPopOperator(operators.at(-1), operator)
    ) {
      output.push(operators.pop());
    }

    operators.push(operator);
    previousType = "operator";
  });

  while (operators.length) {
    const operator = operators.pop();

    if (operator === "(") {
      throw new Error("الأقواس غير متوازنة.");
    }

    output.push(operator);
  }

  return output;
}

function shouldPopOperator(top, current) {
  const precedence = {
    "+": 1,
    "-": 1,
    "*": 2,
    "/": 2,
    "u-": 3,
  };

  const rightAssociative = current === "u-";

  if (rightAssociative) {
    return precedence[top] > precedence[current];
  }

  return precedence[top] >= precedence[current];
}

function evaluateRpn(rpn) {
  const stack = [];

  rpn.forEach((token) => {
    if (isNumber(token)) {
      stack.push(Number(token));
      return;
    }

    if (token === "%") {
      if (!stack.length) {
        throw new Error("استخدام % غير صحيح.");
      }

      stack.push(stack.pop() / 100);
      return;
    }

    if (token === "u-") {
      if (!stack.length) {
        throw new Error("العدد السالب غير مكتمل.");
      }

      stack.push(-stack.pop());
      return;
    }

    if (stack.length < 2) {
      throw new Error("المعادلة غير مكتملة.");
    }

    const right = stack.pop();
    const left = stack.pop();

    switch (token) {
      case "+":
        stack.push(left + right);
        break;
      case "-":
        stack.push(left - right);
        break;
      case "*":
        stack.push(left * right);
        break;
      case "/":
        if (right === 0) {
          throw new Error("لا يمكن القسمة على صفر.");
        }
        stack.push(left / right);
        break;
      default:
        throw new Error("عملية غير مدعومة.");
    }
  });

  if (stack.length !== 1 || !Number.isFinite(stack[0])) {
    throw new Error("تعذر حساب النتيجة.");
  }

  return stack[0];
}

function isNumber(value) {
  return /^(\d+\.?\d*|\.\d+)$/.test(value);
}

function formatResult(value) {
  const rounded = Number.parseFloat(value.toPrecision(12));
  const formatted = resultFormatter.format(rounded);

  if (formatted === "-0") {
    return "0";
  }

  return formatted;
}

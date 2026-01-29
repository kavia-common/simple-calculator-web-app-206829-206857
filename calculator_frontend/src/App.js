import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";

/**
 * Returns true if the string is a valid number token we can parse reliably.
 * Allows "12", "12.", ".5", "0.5"
 */
function isNumericToken(token) {
  return /^(\d+(\.\d*)?|\.\d+)$/.test(token);
}

/**
 * Format result for display:
 * - Show integers without trailing decimals
 * - Limit long floats to a sensible precision
 */
function formatResult(value) {
  if (!Number.isFinite(value)) return "Error";
  // Avoid floating point noise (e.g., 0.30000000004)
  const rounded = Math.round((value + Number.EPSILON) * 1e12) / 1e12;
  // If still too long, use exponential for huge/small numbers
  const s = String(rounded);
  if (s.length > 14) return rounded.toExponential(8);
  return s;
}

const OPS = new Set(["+", "−", "×", "÷"]);

/**
 * Convert display operator to JS operator.
 */
function toJsOp(op) {
  if (op === "−") return "-";
  if (op === "×") return "*";
  if (op === "÷") return "/";
  return op;
}

/**
 * Safe-ish expression evaluation for a basic calculator:
 * - We only allow digits, decimal points, and operators.
 * - We build a JS expression from tokens and evaluate.
 *
 * Note: This is not a general-purpose expression parser; it's constrained to our tokens.
 */
function evaluateTokens(tokens) {
  if (!tokens.length) return { ok: true, value: 0 };

  const last = tokens[tokens.length - 1];
  if (OPS.has(last)) {
    return { ok: false, error: "Incomplete expression" };
  }

  // Validate alternating pattern: number (op number)*
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (i % 2 === 0) {
      if (!isNumericToken(t)) return { ok: false, error: "Invalid number" };
    } else {
      if (!OPS.has(t)) return { ok: false, error: "Invalid operator" };
    }
  }

  const jsExpr = tokens
    .map((t) => (OPS.has(t) ? toJsOp(t) : t))
    .join("");

  // We keep eval usage constrained by strict token validation above.
  // eslint-disable-next-line no-eval
  const value = eval(jsExpr);

  if (value === Infinity || value === -Infinity || Number.isNaN(value)) {
    return { ok: false, error: "Math error" };
  }

  return { ok: true, value };
}

// PUBLIC_INTERFACE
function App() {
  /**
   * tokens represent: [number, op, number, op, number, ...]
   * current input is always kept in the last number token.
   */
  const [tokens, setTokens] = useState(["0"]);
  const [resultPreview, setResultPreview] = useState(null);
  const [error, setError] = useState(null);

  const expressionDisplay = useMemo(() => {
    return tokens.join(" ");
  }, [tokens]);

  const lastToken = tokens[tokens.length - 1];

  const recomputePreview = useCallback(
    (nextTokens) => {
      const evaluation = evaluateTokens(nextTokens);
      if (evaluation.ok) {
        setResultPreview(formatResult(evaluation.value));
        setError(null);
      } else {
        setResultPreview(null);
        setError(evaluation.error);
      }
    },
    [setResultPreview, setError]
  );

  useEffect(() => {
    recomputePreview(tokens);
  }, [tokens, recomputePreview]);

  const clearAll = useCallback(() => {
    setTokens(["0"]);
    setError(null);
    setResultPreview(null);
  }, []);

  const backspace = useCallback(() => {
    setTokens((prev) => {
      const next = [...prev];
      const tail = next[next.length - 1];

      // If last token is an operator, remove it and keep previous number
      if (OPS.has(tail)) {
        next.pop();
        return next.length ? next : ["0"];
      }

      // Otherwise, remove one character from the number token
      const updated = tail.length <= 1 ? "0" : tail.slice(0, -1);

      next[next.length - 1] = updated;
      // If we now have "... op 0" and it's the only number after op, keep as is
      return next;
    });
  }, []);

  const inputDigit = useCallback((digit) => {
    setTokens((prev) => {
      const next = [...prev];
      const tail = next[next.length - 1];

      // If tail is operator, start a new number token
      if (OPS.has(tail)) {
        next.push(digit);
        return next;
      }

      // Replace leading 0 unless building a decimal like "0.x"
      if (tail === "0") return [...next.slice(0, -1), digit];

      // If tail is "-0" (shouldn't happen in our UI), normalize
      if (tail === "-0") return [...next.slice(0, -1), `-${digit}`];

      return [...next.slice(0, -1), tail + digit];
    });
  }, []);

  const inputDecimal = useCallback(() => {
    setTokens((prev) => {
      const next = [...prev];
      const tail = next[next.length - 1];

      if (OPS.has(tail)) {
        next.push("0.");
        return next;
      }

      if (tail.includes(".")) return next;
      return [...next.slice(0, -1), `${tail}.`];
    });
  }, []);

  const toggleSign = useCallback(() => {
    setTokens((prev) => {
      const next = [...prev];
      const tail = next[next.length - 1];

      // If operator is last, toggle sign on the next number (start negative)
      if (OPS.has(tail)) {
        next.push("-0");
        return next;
      }

      if (tail === "0") return next; // keep simple
      if (tail.startsWith("-")) {
        next[next.length - 1] = tail.slice(1);
      } else {
        next[next.length - 1] = `-${tail}`;
      }
      return next;
    });
  }, []);

  const inputOperator = useCallback((op) => {
    setTokens((prev) => {
      const next = [...prev];
      const tail = next[next.length - 1];

      // If last token is operator, replace it (user changing mind)
      if (OPS.has(tail)) {
        next[next.length - 1] = op;
        return next;
      }

      // If last token is a valid number, append operator
      if (isNumericToken(tail) || /^-?0(\.\d*)?$/.test(tail)) {
        next.push(op);
        return next;
      }

      return next;
    });
  }, []);

  const percent = useCallback(() => {
    setTokens((prev) => {
      const next = [...prev];
      const tail = next[next.length - 1];

      if (OPS.has(tail)) return next;
      if (!isNumericToken(tail) && tail !== "-0") return next;

      const n = Number(tail);
      const p = n / 100;
      next[next.length - 1] = String(p);
      return next;
    });
  }, []);

  const equals = useCallback(() => {
    setTokens((prev) => {
      const evaluation = evaluateTokens(prev);
      if (!evaluation.ok) {
        setError(evaluation.error);
        return prev;
      }
      const finalValue = formatResult(evaluation.value);
      setError(null);
      setResultPreview(finalValue);
      return [finalValue];
    });
  }, []);

  const handleButton = useCallback(
    (key) => {
      if (key >= "0" && key <= "9") return inputDigit(key);
      if (key === ".") return inputDecimal();

      if (key === "+" || key === "-" || key === "*" || key === "/") {
        const map = { "+": "+", "-": "−", "*": "×", "/": "÷" };
        return inputOperator(map[key]);
      }

      if (key === "Enter" || key === "=") return equals();
      if (key === "Backspace") return backspace();
      if (key === "Escape") return clearAll();

      return undefined;
    },
    [inputDigit, inputDecimal, inputOperator, equals, backspace, clearAll]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      // Prevent page scrolling on space or other keys not used
      const relevant =
        (e.key >= "0" && e.key <= "9") ||
        e.key === "." ||
        e.key === "+" ||
        e.key === "-" ||
        e.key === "*" ||
        e.key === "/" ||
        e.key === "Enter" ||
        e.key === "=" ||
        e.key === "Backspace" ||
        e.key === "Escape";

      if (!relevant) return;
      e.preventDefault();
      handleButton(e.key);
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleButton]);

  return (
    <div className="App">
      <main className="calcShell" aria-label="Retro Calculator">
        <header className="calcHeader">
          <div className="brand">
            <div className="brandTitle">RETRO CALC</div>
            <div className="brandTag">Basic • Fast • Clean</div>
          </div>

          <div className="kbdHint" aria-label="Keyboard hint">
            Keys: 0-9 · + − × ÷ · Enter · Backspace · Esc
          </div>
        </header>

        <section className="display" aria-label="Calculator display">
          <div className="expression" aria-label="Expression">
            {expressionDisplay}
          </div>

          <div className="resultRow">
            <div className="status" role="status" aria-live="polite">
              {error ? `⚠ ${error}` : "Ready"}
            </div>
            <div className="result" aria-label="Result preview">
              {resultPreview ?? "—"}
            </div>
          </div>
        </section>

        <section className="keypad" aria-label="Calculator keypad">
          <button className="key keyFn" onClick={clearAll} aria-label="Clear">
            AC
          </button>
          <button
            className="key keyFn"
            onClick={backspace}
            aria-label="Backspace"
          >
            ⌫
          </button>
          <button
            className="key keyFn"
            onClick={percent}
            aria-label="Percent"
          >
            %
          </button>
          <button
            className="key keyOp"
            onClick={() => inputOperator("÷")}
            aria-label="Divide"
          >
            ÷
          </button>

          <button className="key" onClick={() => inputDigit("7")} aria-label="7">
            7
          </button>
          <button className="key" onClick={() => inputDigit("8")} aria-label="8">
            8
          </button>
          <button className="key" onClick={() => inputDigit("9")} aria-label="9">
            9
          </button>
          <button
            className="key keyOp"
            onClick={() => inputOperator("×")}
            aria-label="Multiply"
          >
            ×
          </button>

          <button className="key" onClick={() => inputDigit("4")} aria-label="4">
            4
          </button>
          <button className="key" onClick={() => inputDigit("5")} aria-label="5">
            5
          </button>
          <button className="key" onClick={() => inputDigit("6")} aria-label="6">
            6
          </button>
          <button
            className="key keyOp"
            onClick={() => inputOperator("−")}
            aria-label="Subtract"
          >
            −
          </button>

          <button className="key" onClick={() => inputDigit("1")} aria-label="1">
            1
          </button>
          <button className="key" onClick={() => inputDigit("2")} aria-label="2">
            2
          </button>
          <button className="key" onClick={() => inputDigit("3")} aria-label="3">
            3
          </button>
          <button
            className="key keyOp"
            onClick={() => inputOperator("+")}
            aria-label="Add"
          >
            +
          </button>

          <button
            className="key keyFn"
            onClick={toggleSign}
            aria-label="Toggle sign"
          >
            +/−
          </button>
          <button className="key keyZero" onClick={() => inputDigit("0")} aria-label="0">
            0
          </button>
          <button className="key" onClick={inputDecimal} aria-label="Decimal point">
            .
          </button>
          <button className="key keyEq" onClick={equals} aria-label="Equals">
            =
          </button>
        </section>

        <footer className="calcFooter">
          <span className="pill">Retro theme</span>
          <span className="pill">Keyboard support</span>
          <span className="pill">Accessible</span>
        </footer>
      </main>
    </div>
  );
}

export default App;

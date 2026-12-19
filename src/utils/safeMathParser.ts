/**
 * Safe recursive-descent mathematical expression evaluator for the Scientific
 * Calculator. Avoids eval(), new Function(), and any dynamic code execution.
 */

type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma';

interface Token {
  type: TokenType;
  value: string;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt');

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      let dots = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dots++;
        if (dots > 1) throw new Error('Invalid number format');
        num += s[i++];
      }
      if (num === '.') throw new Error('Invalid decimal point');
      // Support scientific notation such as 1e-3, 2.5E+4, 6e23
      if (i < s.length && (s[i] === 'e' || s[i] === 'E')) {
        const nextCh = s[i + 1];
        const nextNext = s[i + 2];
        const hasSignedDigits =
          (nextCh === '+' || nextCh === '-') && nextNext !== undefined && /[0-9]/.test(nextNext);
        const hasPlainDigits = nextCh !== undefined && /[0-9]/.test(nextCh);
        if (hasSignedDigits || hasPlainDigits) {
          num += s[i++]; // e/E
          if (s[i] === '+' || s[i] === '-') num += s[i++];
          while (i < s.length && /[0-9]/.test(s[i])) {
            num += s[i++];
          }
        }
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        id += s[i++];
      }
      tokens.push({ type: 'ident', value: id.toLowerCase() });
      continue;
    }
    if ('+-*/^%!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unsupported character: ${ch}`);
  }
  return tokens;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new Error('Factorial requires a non-negative integer');
  }
  if (n > 170) throw new Error('Factorial overflow');
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

export function evaluateScientificExpression(
  expression: string,
  angleMode: 'DEG' | 'RAD' = 'DEG'
): number {
  const trimmed = expression.trim();
  if (!trimmed) throw new Error('Enter an expression');
  if (trimmed.length > 200) throw new Error('Expression too long');

  const tokens = tokenize(trimmed);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (x: number) => (angleMode === 'DEG' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angleMode === 'DEG' ? (x * 180) / Math.PI : x);

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek()!.value === '*' || peek()!.value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    if (peek()?.type === 'op' && peek()!.value === '^') {
      consume();
      // Right-associative power whose exponent allows unary sign (e.g. 2^-2 = 0.25, 2^3^2 = 512, -2^2 = -4)
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek()!.value === '!' || peek()!.value === '%')) {
      const op = consume().value;
      val = op === '!' ? factorial(val) : val / 100;
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') {
      consume();
      const n = Number(tok.value);
      if (!Number.isFinite(n)) throw new Error('Invalid number');
      return n;
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }

    if (tok.type === 'ident') {
      consume();
      const name = tok.value;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;

      if (peek()?.type !== 'lparen') {
        throw new Error(`Unknown identifier: ${name}`);
      }
      consume(); // '('
      const args: number[] = [];
      if (peek()?.type !== 'rparen') {
        args.push(parseExpression());
        while (peek()?.type === 'comma') {
          consume();
          args.push(parseExpression());
        }
      }
      if (peek()?.type !== 'rparen') throw new Error(`Missing ')' after ${name}(`);
      consume(); // ')'

      const a = args[0];
      if (args.length !== 1 && name !== 'pow') {
        throw new Error(`${name}() expects 1 argument`);
      }

      switch (name) {
        case 'sin':
          return Math.sin(toRad(a));
        case 'cos':
          return Math.cos(toRad(a));
        case 'tan':
          return Math.tan(toRad(a));
        case 'asin':
          if (a < -1 || a > 1) throw new Error('asin domain is [-1, 1]');
          return fromRad(Math.asin(a));
        case 'acos':
          if (a < -1 || a > 1) throw new Error('acos domain is [-1, 1]');
          return fromRad(Math.acos(a));
        case 'atan':
          return fromRad(Math.atan(a));
        case 'sqrt':
          if (a < 0) throw new Error('Cannot take square root of negative number');
          return Math.sqrt(a);
        case 'cbrt':
          return Math.cbrt(a);
        case 'ln':
          if (a <= 0) throw new Error('ln domain is > 0');
          return Math.log(a);
        case 'log':
          if (a <= 0) throw new Error('log domain is > 0');
          return Math.log10(a);
        case 'abs':
          return Math.abs(a);
        case 'exp':
          return Math.exp(a);
        case 'pow':
          if (args.length !== 2) throw new Error('pow() expects 2 arguments');
          return Math.pow(args[0], args[1]);
        default:
          throw new Error(`Unsupported function: ${name}`);
      }
    }

    throw new Error(`Unexpected token: ${tok.value}`);
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected token: ${tokens[pos].value}`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Result is not finite');
  }
  // Round floating-point noise like 0.30000000000000004
  return Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(12));
}

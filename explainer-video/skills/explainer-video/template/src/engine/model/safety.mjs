// Safety rules for web walkthroughs. The runner never pays, buys, logs in or types a
// secret, and it stops before a final action (send, publish, delete and the like) unless
// the steps file marks that step as confirmed by the user. The same rules run twice: on
// the steps file before the browser opens, and on the real element just before the action.
//
// English and Dutch words, matched as whole words. Plain JavaScript without dependencies.

/** Payments and purchases: always refused, also with confirmedByUser. */
export const PAYMENT_WORDS = Object.freeze([
  "pay",
  "pay now",
  "payment",
  "checkout",
  "check out",
  "purchase",
  "buy",
  "buy now",
  "order now",
  "place order",
  "place your order",
  "complete order",
  "complete purchase",
  "add to cart",
  "add to basket",
  "upgrade now",
  "upgrade plan",
  "upgrade to pro",
  "donate",
  "betalen",
  "betaal",
  "nu betalen",
  "afrekenen",
  "bestellen",
  "bestel",
  "bestelling plaatsen",
  "kopen",
  "koop",
  "koop nu",
  "in winkelwagen",
  "doneren",
  "nu upgraden",
]);

/** Final actions: the runner stops before them unless the step has confirmedByUser: true. */
export const FINAL_WORDS = Object.freeze([
  "send",
  "send now",
  "submit",
  "publish",
  "post",
  "delete",
  "remove",
  "confirm",
  "share",
  "invite",
  "transfer",
  "sign up",
  "register",
  "subscribe",
  "unsubscribe",
  "apply now",
  "submit application",
  "archive",
  "deactivate",
  "reply",
  "forward",
  "sign document",
  "verstuur",
  "versturen",
  "verzend",
  "verzenden",
  "stuur bericht",
  "stuur door",
  "publiceer",
  "publiceren",
  "plaats bericht",
  "plaats reactie",
  "plaatsen",
  "verwijder",
  "verwijderen",
  "bevestig",
  "bevestigen",
  "deel bericht",
  "delen",
  "nodig uit",
  "uitnodigen",
  "indienen",
  "aanmelden",
  "registreren",
  "inschrijven",
  "abonneren",
  "archiveren",
  "opzeggen",
  "beantwoorden",
  "doorsturen",
  "ondertekenen",
]);

/** Fields the runner never types into. */
export const SECRET_FIELD_WORDS = Object.freeze([
  "password",
  "passwd",
  "passcode",
  "wachtwoord",
  "pincode",
  "pin",
  "cvc",
  "cvv",
  "card number",
  "credit card",
  "kaartnummer",
  "iban",
  "token",
  "api key",
  "apikey",
  "secret",
  "otp",
  "2fa",
  "one-time code",
  "verification code",
  "verificatiecode",
  "security code",
  "beveiligingscode",
  "bsn",
  "social security",
]);

/** Addresses of payment pages: a goto or a link there is refused. */
export const PAYMENT_URL = /(checkout|payment|billing|\/cart(\/|\?|$)|\/basket(\/|\?|$)|\/pay(\/|\?|$)|afrekenen|betalen|winkelwagen)/i;

/** Autocomplete values of credential and card fields. */
export const SECRET_AUTOCOMPLETE = /^(current-password|new-password|one-time-code|cc-number|cc-csc|cc-exp|cc-exp-month|cc-exp-year|cc-name|cc-type)$/i;

const escape = (/** @type {string} */ word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");

const wordsPattern = (/** @type {readonly string[]} */ words) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(${[...words].sort((a, b) => b.length - a.length).map(escape).join("|")})(?![\\p{L}\\p{N}])`, "iu");

const PAYMENT_PATTERN = wordsPattern(PAYMENT_WORDS);
const FINAL_PATTERN = wordsPattern(FINAL_WORDS);
const SECRET_PATTERN = wordsPattern(SECRET_FIELD_WORDS);

/**
 * The first payment word in any of the texts, or null.
 * @param {readonly (string | undefined | null)[]} texts
 */
export const paymentWord = (texts) => firstMatch(PAYMENT_PATTERN, texts);

/**
 * The first final-action word in any of the texts, or null.
 * @param {readonly (string | undefined | null)[]} texts
 */
export const finalWord = (texts) => firstMatch(FINAL_PATTERN, texts);

/**
 * The first secret-field word in any of the texts, or null.
 * @param {readonly (string | undefined | null)[]} texts
 */
export const secretFieldWord = (texts) => firstMatch(SECRET_PATTERN, texts);

/**
 * @param {RegExp} pattern
 * @param {readonly (string | undefined | null)[]} texts
 */
const firstMatch = (pattern, texts) => {
  for (const text of texts) {
    if (typeof text !== "string" || text === "") {
      continue;
    }
    // Selectors and names often join words with - or _; read those as spaces.
    const m = pattern.exec(text.replace(/[-_]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"));
    if (m) {
      return m[1].toLowerCase().replace(/\s+/g, " ");
    }
  }
  return null;
};

/**
 * Whether a digit string passes the Luhn check that card numbers use.
 * @param {string} digits
 */
const luhn = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) {
        d -= 9;
      }
    }
    sum += d;
  }
  return sum % 10 === 0;
};

/**
 * Why a text looks like a secret, or null. Catches card numbers, IBANs, API keys and long
 * random tokens; ordinary words, sentences, search terms and short numbers pass.
 * @param {string} text
 * @returns {string | null}
 */
export const secretTextReason = (text) => {
  const compact = text.replace(/[\s-]/g, "");
  if (/^\d{13,19}$/.test(compact) && luhn(compact)) {
    return "it looks like a card number";
  }
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/i.test(compact)) {
    return "it looks like an IBAN";
  }
  if (/\b(sk|pk|rk|ghp|gho|ghs|xox[abp]|AKIA|AIza)[-_A-Za-z0-9]{12,}/.test(text)) {
    return "it looks like an API key";
  }
  for (const word of text.split(/\s+/)) {
    if (word.length >= 24 && /^[A-Za-z0-9_\-+/=.]+$/.test(word) && /\d/.test(word) && /[a-z]/.test(word) && /[A-Z]/.test(word)) {
      return "it looks like a token or key";
    }
  }
  return null;
};

/**
 * @typedef {object} ElementFacts
 * @property {string[]} texts        visible text, accessible name, value, title, aria-label
 * @property {string} [href]         where a link goes
 * @property {boolean} [submitsForm] the action submits a form (a submit button, or Enter in a form)
 * @property {boolean} [searchForm]  that form is a search form
 * @property {boolean} [passwordForm] that form has a password field
 * @property {string} [formText]     the text of the form's submit button; counts only when the action submits the form
 * @property {string} [formAction]   the form's action address; counts only when the action submits the form
 */

/**
 * @typedef {object} Verdict
 * @property {"payment" | "credentials" | "final" | null} kind
 * @property {string} reason
 */

/**
 * What a click (or Enter) on an element amounts to. "payment" and "credentials" are always
 * refused; "final" needs the user's confirmation; null is an ordinary action.
 * @param {ElementFacts} facts
 * @returns {Verdict}
 */
export const classifyAction = (facts) => {
  const texts = facts.submitsForm ? [...facts.texts, facts.formText, facts.formAction] : [...facts.texts];
  const pay = paymentWord(texts);
  if (pay) {
    return { kind: "payment", reason: `it looks like a payment or purchase ("${pay}")` };
  }
  if ((facts.href && PAYMENT_URL.test(facts.href)) || (facts.submitsForm && facts.formAction && PAYMENT_URL.test(facts.formAction))) {
    return { kind: "payment", reason: "it leads to a payment page" };
  }
  if (facts.submitsForm && facts.passwordForm) {
    return { kind: "credentials", reason: "it submits a form with a password field" };
  }
  const final = finalWord(texts);
  if (final) {
    return { kind: "final", reason: `it looks like a final action ("${final}")` };
  }
  if (facts.submitsForm && !facts.searchForm) {
    return { kind: "final", reason: "it submits a form that is not a search form" };
  }
  return { kind: null, reason: "" };
};

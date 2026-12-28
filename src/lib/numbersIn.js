/**
 * The amounts and times in a spoken sentence, to be looked at before anything is searched (28 Dec). In a loud shop "twenty
 * thousand" was heard as 200, and once as 20 months: words that look right and are not. Read from the box as it stands, so
 * a change made by hand shows at once.
 */
const TIMES = [
  ['day', /^(days?|రోజు|దినా|दिन)/i], ['week', /^(weeks?|వార|हफ|सप्ताह)/i], ['month', /^(months?|నెల|महीन|माह)/i], ['year', /^(years?|సంవత్స|ఏళ్|ఏడాది|साल|वर्ष)/i]
];
/** Said of how often, not how much: "3 times", "5 సార్లు". */
const OFTEN = /^(times?|visits?|bills?|సార|బిల్లు|बार|बिल|points?|పాయింట|पॉइंट|sarees?|pieces?)/i;
/** Less than this for all somebody spent is seldom what a clothing shop asks for. */
const SMALL = 1000;

export function numbersIn(text) {
  const words = text.trim().split(/\s+/), out = [];
  words.forEach((w, i) => {
    const m = w.match(/^[₹("“]*(\d[\d,]*(?:\.\d+)?)(k?)[.,!?।)"”]*$/i), next = words[i + 1] ?? '';
    if (!m) return;
    const n = Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1), unit = TIMES.find(([, like]) => like.test(next));
    if (!Number.isFinite(n) || n <= 0) return;
    if (unit) { out.push({ kind: 'time', says: `${n} ${unit[0]}${n === 1 ? '' : 's'}`, odd: n * { day: 1, week: 7, month: 30, year: 365 }[unit[0]] > 550 }); return; }
    if (OFTEN.test(next) || n < 100 || /^\d{6}$/.test(m[1])) return;
    out.push({ kind: 'amount', says: `₹${n.toLocaleString('en-IN')}`, odd: n < SMALL });
  });
  return out.filter((x, i) => out.findIndex(y => y.says === x.says) === i);
}

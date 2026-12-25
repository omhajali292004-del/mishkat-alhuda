// نطق الحروف للشيخ أيمن رشدي سويد. تُشغَّل من يوتيوب نفسه بمشغّله الرسمي، ولا يُنسخ منها شيء في الموقع.
// D: تدريب على نطق الحرف (قناة ابن التراب) · S: شرح الحرف من «سلسلة الحروف العربية» في القناة الرسمية للشيخ
export const D = { 'ء': 'wDVjOQRe8DM', 'هـ': 'oTxH_j79C2U', 'ع': '8ihaJUUOJdU', 'ح': 'dBixwRwNUo8', 'غ': 'QXNV42JvQq4', 'خ': 'QfENVcYzRwU', 'ق': 'hQlt9R8y3w8', 'ك': 'ECsFGTmxXw0', 'ج': 'EhP7FosD-PI', 'ش': 'd0bqNV39mK0', 'ي': '5GTkwe8dWn0', 'ض': '7gVFozWfO_Q', 'ل': 'PXyAXhU2h1Q', 'ن': 'iqJS40_N_DM', 'ر': 'dJ2BwpMlhg0', 'ط': 'gUo2PaZ5CkE', 'د': 'kt7r4Mzcv_0', 'ت': 'xBdQyMx-jfE', 'ص': 'xmJteNcyL1M', 'س': '4hGhFgEvepI', 'ز': 'r2bqGSb3ZZM', 'ظ': 'TShKxM2cqkE', 'ذ': 'ToRUzFWXL8s', 'ث': 'MIyj2-42TuE', 'ف': 'nYQMltvGsdo', 'ب': '9CvcYhCz_NM', 'م': '_THCWBkrPAQ', 'و': 'INXKSJPMI7Y' };
export const S = { 'م': 'tWRz4rWPuIM', 'ف': 'q4aBMRXCqkU', 'و': 'Rx5fGIsTycg', 'ظ': 'DDvJKNQaEAI', 'س': '0-TVbZ5zZwE', 'ث': '8qORFReh9Xk', 'ذ': '8qORFReh9Xk', 'ز': '68MLdcrYh88', 'د': 'PMroDhynuUY', 'ر': 'lfSnx-3xMv8', 'ج': '-T1lUoAC7BE', 'ط': 'WykxsArGLqg', 'ن': 'h59PkWYI0bk', 'ل': 'bNqBT4CIT6I', 'ض': '8nZ1SaKJyuI', 'ي': '2H4nNYWzrzw', 'ك': 'FpKjLAjUXhw', 'ش': 'Da0nBzRhFTo', 'خ': '79bQscAJ5bo', 'ح': '8RC7L5_h278', 'ت': 'OEKdyCu5tYI', 'ب': 'WGU8Sd6vFKg', 'ع': '2LRv-JVSQzQ', 'هـ': 'Fl3YcQBkWiU' };
export const LECTURE = '7Cm8RHNDPQ0';   // محاضرة مخارج الحروف (القناة الرسمية)
const key = (c) => (c === 'ه' ? 'هـ' : c === 'غنة' ? 'ن' : c);
/** ما يُعرض للحرف: نطقه وشرحه. وحروف المدّ لها المحاضرة */
export const clipsOf = (c, mk) => mk === 'jawf' || c === 'ا' ? { talk: LECTURE, lec: 1 } : { say: D[key(c)], talk: S[key(c)] };
export const embed = (id) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;

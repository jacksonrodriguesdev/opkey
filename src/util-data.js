const p2 = n => String(n).padStart(2, '0');
exports.sql = (d, h = true) => { d = new Date(d); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` + (h ? ` ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}` : ''); };

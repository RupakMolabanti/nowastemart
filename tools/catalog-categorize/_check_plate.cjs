const x = require("./out-mapped-xlsx/category-updates-from-xlsx.json");
const d = require("./category-updates.json");
const exp = require("./out-final/products-instock-export.json");
const name = "10'' ROUND PLATE";
console.log("in applied updates", d.updates.filter((u) => u.name === name));
console.log("in from-xlsx updates", x.updates.filter((u) => u.name === name));
console.log("in instock export", exp.products.filter((p) => p.name === name));
const household = d.updates.filter((u) => String(u.to).startsWith("Household"));
console.log("household updates count", household.length, household.slice(0, 5));
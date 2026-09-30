const fs=require("fs");
const csv=fs.readFileSync("tools/catalog-categorize/out-latest/instock-category-report.csv","utf8").split(/\n/).slice(1);
function parse(line){
  const m=[]; let cur="",q=false;
  for (const ch of line){ if(ch==='"'){q=!q;continue;} if(ch===','&&!q){m.push(cur);cur="";continue;} cur+=ch;} m.push(cur); return m;
}
const rows=csv.filter(Boolean).map(parse);
const bare=rows.filter(r=>r[2]==="General" && !r[3]);
console.log("bare General", bare.length);
bare.slice(0,40).forEach(r=>console.log(r[0]));
for (const q of ["BUTTER BISCUIT","GD BUTTER","MASALA PEANUT","MASALA GROUND","TEA MASALA","SHAHI PANEER","GOOD DAY","GOODDAY"]) {
  const hits=rows.filter(r=>String(r[0]).toUpperCase().includes(q));
  console.log("\n"+q+" ("+hits.length+")");
  hits.slice(0,10).forEach(r=>console.log(" ", r[4], "|", r[0]));
}

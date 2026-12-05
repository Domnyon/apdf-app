const path = require("node:path");
const XLSX = require("xlsx");

const outputDirectory = path.join(process.env.TEMP, "apdf-office-tests");
const workbook = XLSX.utils.book_new();
const worksheet = XLSX.utils.aoa_to_sheet([
  ["Client name", "Amount", "Date"],
  ["Sample Client", 125.5, "2026-12-05"],
  ["Office QA", 80, "2026-12-06"],
]);
worksheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
XLSX.utils.book_append_sheet(workbook, worksheet, "Smoke test");
XLSX.writeFile(workbook, path.join(outputDirectory, "smoke.xlsx"), { bookType: "xlsx" });
XLSX.writeFile(workbook, path.join(outputDirectory, "smoke.xls"), { bookType: "xls" });
console.log("Created temporary XLSX and XLS samples.");

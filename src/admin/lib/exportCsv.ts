// Guard against spreadsheet formula injection in all exported user-controlled cells.
export function csvCell(value: unknown): string {
  let s=String(value??"");
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)) s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
export function exportCsv(filename:string, header:string[], rows:unknown[][]) {
  const csv=[header,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8;"}));
  const anchor=document.createElement("a");anchor.href=url;anchor.download=filename;
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

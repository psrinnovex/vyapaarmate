/** Expo web (for checking screens): the browser downloads the file. */
export async function saveFile(name: string, content: string, kind: "pdf" | "csv", _title: string) {
  const type = kind === "pdf" ? "application/pdf" : "text/csv;charset=utf-8";
  const url = URL.createObjectURL(new Blob([kind === "csv" ? `﻿${content}` : content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

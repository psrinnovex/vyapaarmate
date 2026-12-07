/** Expo web (for checking screens): the browser downloads the file. */
export async function shareFile(name: string, text: string, mimeType: string, _title: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mimeType};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

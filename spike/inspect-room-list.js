// 이어하기 창을 열고 최상위 문서의 DevTools Console에서 실행한다.
(() => {
  const list = document.querySelector('[data-testid="saved-room-list-scroll"]');
  if (!list || list.getAttribute("aria-busy") === "true") {
    return "top에서 이어하기 목록 로딩을 확인해 줘.";
  }
  const titles = [], previews = [];
  const group = (values, text) => {
    if (!text) return null;
    if (!values.includes(text)) values.push(text);
    return values.indexOf(text) + 1;
  };
  const buttons = list.querySelectorAll(":scope > * > button:not([aria-expanded])");
  const rows = [...buttons].map((button, i) => {
    const [title, detail] = button.querySelectorAll(":scope > span");
    const separator = detail?.querySelector(":scope > span");
    let preview = "";
    for (let n = separator?.nextSibling; n; n = n.nextSibling) {
      preview += n.textContent;
    }
    return {
      row: i + 1,
      titleGroup: group(titles, title?.textContent.trim()),
      previewGroup: group(previews, preview.trim()),
      separatorFound: !!separator
    };
  });
  return JSON.stringify(rows);
})();

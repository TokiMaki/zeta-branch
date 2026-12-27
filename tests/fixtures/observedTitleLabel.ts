// 사용자가 제공한 시험용 DOM. 식별자와 입력값은 제품 코드에 사용하지 않는다.
export const observedTitleLabel = `<label for="dynamic-id">
  <input id="dynamic-id"
         autocomplete="off"
         placeholder="제목을 입력해 주세요"
         maxlength="30"
         value="테스트">
  <button>
    <svg viewBox="0 0 16 16">
      <path d="m12.5 3.5-9 9m9 0-9-9"></path>
    </svg>
  </button>
</label>`;

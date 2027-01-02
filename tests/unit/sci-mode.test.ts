import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import Calculator from '../../src/components/Calculator.vue';

// 科學模式 UI 護欄 (issue #59 / SCI-2)。以 @vue/test-utils 在 jsdom 掛載元件，
// 透過點擊與使用者相同路徑的按鈕驅動，驗證：ƒ 切換＋持久化、函式鍵 insertion、
// DEG/RAD 切換＋持久化、angleMode 傳遞給 parseExpression（三個 call site 中的
// preview / = / M+ 路徑）。幾合斷言不在 unit 層（jsdom 無版面），交給 e2e。

async function press(wrapper: ReturnType<typeof mount>, testId: string) {
  const btn = wrapper.find(`button[data-test="${testId}"]`);
  if (!btn.exists()) throw new Error(`button data-test="${testId}" not found`);
  await btn.trigger('click');
}

function displayText(wrapper: ReturnType<typeof mount>): string {
  return wrapper.find('[data-testid="display"]').text().trim();
}

function sciToggle(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('[data-testid="sci-mode-toggle"]');
}

function funcPanel(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('[data-testid="func-panel"]');
}

// Type a full expression by data-test ids, e.g. typeExpr(w, ['func-sin','3','0',...])
async function pressLabel(wrapper: ReturnType<typeof mount>, label: string) {
  const btn = wrapper
    .findAll('button')
    .find((b) => b.attributes('data-label') === label);
  if (!btn) throw new Error(`button with data-label="${label}" not found`);
  await btn.trigger('click');
}

let wrapper: ReturnType<typeof mount>;

beforeEach(() => {
  window.localStorage.clear();
  wrapper = mount(Calculator);
});

describe('ƒ 科學模式切換 (AC1/AC3)', () => {
  it('預設為基本模式：面板收合、aria-pressed=false、aria-label=下一個動作', () => {
    const t = sciToggle(wrapper);
    expect(t.attributes('aria-pressed')).toBe('false');
    expect(t.attributes('aria-label')).toBe('切換為科學模式');
    expect(funcPanel(wrapper).classes()).not.toContain('func-panel--open');
  });

  it('點擊後開啟科學模式：aria-pressed=true、aria-label 換動作、面板打開', async () => {
    await sciToggle(wrapper).trigger('click');
    const t = sciToggle(wrapper);
    expect(t.attributes('aria-pressed')).toBe('true');
    expect(t.attributes('aria-label')).toBe('切換為基本模式');
    expect(funcPanel(wrapper).classes()).toContain('func-panel--open');
    // 開狀態有非顏色形狀線索（小圓點元素存在）
    expect(t.find('.sci-mode-dot').exists()).toBe(true);
  });

  it('持久化到 localStorage calc-sci-mode-v1', async () => {
    await sciToggle(wrapper).trigger('click');
    expect(window.localStorage.getItem('calc-sci-mode-v1')).toBe('1');
    await sciToggle(wrapper).trigger('click');
    expect(window.localStorage.getItem('calc-sci-mode-v1')).toBe('0');
  });

  it('重掛後讀回持久化的科學模式', async () => {
    await sciToggle(wrapper).trigger('click');
    wrapper.unmount();
    wrapper = mount(Calculator);
    expect(sciToggle(wrapper).attributes('aria-pressed')).toBe('true');
    expect(funcPanel(wrapper).classes()).toContain('func-panel--open');
  });

  it('ƒ 鈕在 .top-row 左側群組、與歷史鈕同列', () => {
    const left = wrapper.find('.top-row-left');
    expect(left.exists()).toBe(true);
    expect(left.find('[data-test="history-toggle"]').exists()).toBe(true);
    expect(sciToggle(wrapper).element.parentElement).toBe(left.element);
  });
});

describe('函式鍵 insertion (AC6)', () => {
  beforeEach(async () => {
    await sciToggle(wrapper).trigger('click');
  });

  it('函式鍵插入開函式 token：sin→sin(、cos→cos(、tan→tan(、log→log(、ln→ln(', async () => {
    for (const [id, token] of [
      ['func-sin', 'sin('],
      ['func-cos', 'cos('],
      ['func-tan', 'tan('],
      ['func-log', 'log('],
      ['func-ln', 'ln('],
    ] as const) {
      await pressLabel(wrapper, 'AC');
      await press(wrapper, id);
      expect(displayText(wrapper)).toBe(token);
    }
  });

  it('常數鍵直接插入：π→π、e→e', async () => {
    await press(wrapper, 'func-pi');
    expect(displayText(wrapper)).toBe('π');
    await pressLabel(wrapper, 'AC');
    await press(wrapper, 'func-e');
    expect(displayText(wrapper)).toBe('e');
  });

  it('data-label＝函式/常數名（與 #58 parser 一致）', () => {
    const labels = ['sin', 'cos', 'tan', 'log', 'ln', 'π', 'e'].map((l) =>
      wrapper
        .findAll('button')
        .some((b) => b.attributes('data-label') === l),
    );
    expect(labels.every(Boolean)).toBe(true);
  });

  it('前導 0 被取代（0 加 sin( 不會變成 0sin(）', async () => {
    await press(wrapper, 'func-sin');
    expect(displayText(wrapper)).toBe('sin(');
  });
});

describe('DEG/RAD 切換與 angleMode 傳遞 (AC5)', () => {
  async function openSci() {
    await sciToggle(wrapper).trigger('click');
  }

  it('預設 RAD：標籤顯示目前模式、aria-label=切換為角度模式、aria-pressed=false', async () => {
    await openSci();
    const key = wrapper.find('button[data-test="func-angle"]');
    expect(key.text()).toBe('RAD');
    expect(key.attributes('aria-label')).toBe('切換為角度模式');
    expect(key.attributes('aria-pressed')).toBe('false');
  });

  it('切換後標籤變 DEG、aria-label=切換為弧度模式、aria-pressed=true', async () => {
    await openSci();
    await press(wrapper, 'func-angle');
    const key = wrapper.find('button[data-test="func-angle"]');
    expect(key.text()).toBe('DEG');
    expect(key.attributes('aria-label')).toBe('切換為弧度模式');
    expect(key.attributes('aria-pressed')).toBe('true');
  });

  it('持久化到 localStorage calc-angle-mode-v1，重掛讀回', async () => {
    await openSci();
    await press(wrapper, 'func-angle');
    expect(window.localStorage.getItem('calc-angle-mode-v1')).toBe('deg');
    wrapper.unmount();
    wrapper = mount(Calculator);
    await sciToggle(wrapper).trigger('click');
    expect(wrapper.find('button[data-test="func-angle"]').text()).toBe('DEG');
  });

  it('DEG 時 sin(30) = 0.5（= 計算路徑傳 angleMode）', async () => {
    await openSci();
    await press(wrapper, 'func-angle'); // -> DEG
    await press(wrapper, 'func-sin');
    await pressLabel(wrapper, '3');
    await pressLabel(wrapper, '0');
    await pressLabel(wrapper, '( )');
    await pressLabel(wrapper, '=');
    expect(displayText(wrapper)).toBe('0.5');
  });

  it('RAD 時 sin(30) ≈ -0.988（30 弧度，= 計算路徑傳 angleMode）', async () => {
    await openSci();
    await press(wrapper, 'func-sin');
    await pressLabel(wrapper, '3');
    await pressLabel(wrapper, '0');
    await pressLabel(wrapper, '( )');
    await pressLabel(wrapper, '=');
    expect(displayText(wrapper)).toBe('-0.988031624093');
  });

  it('live preview 也用目前 angleMode（DEG 時 sin(30)+0 預覽 0.5）', async () => {
    await openSci();
    await press(wrapper, 'func-angle'); // -> DEG
    await press(wrapper, 'func-sin');
    await pressLabel(wrapper, '3');
    await pressLabel(wrapper, '0');
    await pressLabel(wrapper, '( )');
    await pressLabel(wrapper, '+');
    await pressLabel(wrapper, '0');
    const preview = wrapper.find('[data-testid="display-preview"]').text().trim();
    expect(preview).toBe('0.5');
  });

  it('M+ 求值路徑也用目前 angleMode（DEG 時 sin(30) 進記憶 = 0.5）', async () => {
    await openSci();
    await press(wrapper, 'func-angle'); // -> DEG
    await press(wrapper, 'func-sin');
    await pressLabel(wrapper, '3');
    await pressLabel(wrapper, '0');
    await pressLabel(wrapper, '( )');
    // M+ 鍵的 data-test 存在於 memory-row（預設收合但 jsdom 仍可點擊）
    const memPlus = wrapper.find('button[data-test="mem-plus"]');
    await memPlus.trigger('click');
    const memRecall = wrapper.find('button[data-test="mem-recall"]');
    await memRecall.trigger('click');
    expect(displayText(wrapper)).toBe('0.5');
  });
});
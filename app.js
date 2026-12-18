// 저장 형식: { "2026-12-18": ["walk", "read"], ... }  날짜별로 한 습관 목록
const STORAGE_KEY = 'habit-checker';

// 휴대폰 현지 시간 기준 "YYYY-MM-DD" (toISOString은 영국 시간이라 한국 오전 9시 전엔 어제가 됨)
function dateKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const BROKEN_KEY = 'habit-checker-broken';

function loadData() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return {};
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}

  // 깨진 기록: 원본 문자열을 먼저 따로 보관하고(예전 보관본이 있으면 덮어쓰지 않게 새 이름), 그다음 빈 기록으로 시작
  const backupKey = localStorage.getItem(BROKEN_KEY) === null ? BROKEN_KEY : `${BROKEN_KEY}-${Date.now()}`;
  localStorage.setItem(backupKey, raw);
  localStorage.setItem(STORAGE_KEY, '{}');
  alert(`저장된 기록을 읽을 수 없어 새로 시작합니다.\n원본은 "${backupKey}"에 보관했습니다.`);
  return {};
}

function saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// 그날 해당 습관을 체크 <-> 해제
function toggleHabit(date, habit) {
  const data = loadData();
  const done = data[date] || [];
  data[date] = done.includes(habit) ? done.filter(h => h !== habit) : [...done, habit];
  if (data[date].length === 0) delete data[date];   // 빈 날짜는 지워서 파일을 깔끔하게
  saveData(data);
}

// 연속 달성 일수: 오늘부터 하루씩 거꾸로 세다가 빠진 날에서 멈춤.
// 오늘 아직 안 했으면 어제부터 셈 (아침에 0일로 보이지 않게)
function getStreak(data, habit, today) {
  const day = new Date(today);
  const doneOn = d => (data[dateKey(d)] || []).includes(habit);
  if (!doneOn(day)) day.setDate(day.getDate() - 1);
  let count = 0;
  while (doneOn(day)) {
    count++;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

const DATE_LABEL = { month: 'long', day: 'numeric', weekday: 'long' };   // "12월 18일 금요일"

// "2026-12-03" -> 그 날짜의 Date
function keyToDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// 달력 칸 HTML (month는 0=1월). 칸 색은 그날 한 개수(data-count), 미래 날짜는 누를 수 없음(disabled)
function calendarHTML(data, today, year, month) {
  const todayKey = dateKey(today);
  const cells = [];
  for (let i = 0; i < new Date(year, month, 1).getDay(); i++) cells.push('<span></span>');   // 1일 앞 빈칸
  const lastDay = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= lastDay; d++) {
    const key = dateKey(new Date(year, month, d));
    const count = (data[key] || []).length;
    if (key > todayKey) {
      cells.push(`<button class="day" disabled>${d}</button>`);
    } else {
      const todayClass = key === todayKey ? ' today' : '';
      cells.push(`<button class="day${todayClass}" data-date="${key}" data-count="${count}"
        aria-label="${month + 1}월 ${d}일, ${count}개 완료">${d}<small>${count}</small></button>`);
    }
  }
  return cells.join('');
}

// 화면을 저장된 기록에 맞게 다시 그림
function render() {
  const today = new Date();
  document.getElementById('today').textContent = today.toLocaleDateString('ko-KR', DATE_LABEL);

  const data = loadData();
  const done = data[dateKey(today)] || [];
  document.querySelectorAll('main > .habits .habit').forEach(btn => {
    const habit = btn.dataset.habit;
    btn.setAttribute('aria-pressed', done.includes(habit));
    const streak = getStreak(data, habit, today);
    const streakEl = btn.querySelector('.streak');
    streakEl.textContent = `🔥 ${streak}일`;
    streakEl.classList.toggle('zero', streak === 0);
  });

  // 보고 있는 달 = 이번 달 + monthOffset (Date가 0월 이하를 알아서 작년으로 넘겨 줌)
  const view = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  document.getElementById('month').textContent = `${view.getFullYear()}년 ${view.getMonth() + 1}월`;
  document.getElementById('days').innerHTML = calendarHTML(data, today, view.getFullYear(), view.getMonth());
  document.getElementById('next-month').disabled = monthOffset >= 0;   // 이번 달보다 미래로는 못 감

  // 수정 창이 열려 있으면 그 날짜의 체크 상태도 갱신
  const dialogDone = data[selectedDate] || [];
  dialog.querySelectorAll('.habit').forEach(btn => {
    btn.setAttribute('aria-pressed', dialogDone.includes(btn.dataset.habit));
  });
}

// 오늘 습관 버튼
document.querySelectorAll('main > .habits .habit').forEach(btn => {
  btn.addEventListener('click', () => {
    toggleHabit(dateKey(new Date()), btn.dataset.habit);
    render();
  });
});

// 달력 ◀ ▶: 0이면 이번 달, -1이면 지난달. 앱을 열 때마다 0부터 시작
let monthOffset = 0;
document.getElementById('prev-month').addEventListener('click', () => {
  monthOffset--;
  render();
});
document.getElementById('next-month').addEventListener('click', () => {
  if (monthOffset < 0) monthOffset++;
  render();
});

// 달력 날짜를 누르면 그날 수정 창 열기
const dialog = document.getElementById('day-dialog');
let selectedDate = null;   // 수정 창에서 고치는 날짜 "YYYY-MM-DD"

document.getElementById('days').addEventListener('click', e => {
  const btn = e.target.closest('.day');
  if (!btn || btn.disabled) return;
  selectedDate = btn.dataset.date;
  document.getElementById('dialog-title').textContent =
    keyToDate(selectedDate).toLocaleDateString('ko-KR', DATE_LABEL);
  render();
  dialog.showModal();
});

dialog.querySelectorAll('.habit').forEach(btn => {
  btn.addEventListener('click', () => {
    toggleHabit(selectedDate, btn.dataset.habit);
    render();
  });
});

// 앱을 켜 둔 채 자정이 지나도, 다시 볼 때 오늘 날짜와 이번 달로 갱신
// (아이폰 홈 화면 앱은 닫아도 백그라운드에 남아 있다가 이 이벤트로 돌아옴)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  monthOffset = 0;
  render();
});

// 브라우저가 저장 공간을 함부로 지우지 않도록 요청 (지원할 때만, 거절돼도 앱은 정상 동작)
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist();
}

console.assert(dateKey(new Date(2026, 0, 5)) === '2026-01-05', 'dateKey 날짜 형식 오류');

render();

// 저장 형식: { "2026-12-18": ["walk", "read"], ... }  날짜별로 한 습관 목록
const STORAGE_KEY = 'habit-checker';

// 휴대폰 현지 시간 기준 "YYYY-MM-DD" (toISOString은 영국 시간이라 한국 오전 9시 전엔 어제가 됨)
function dateKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function loadData() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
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

// 화면을 저장된 기록에 맞게 다시 그림
function render() {
  const today = new Date();
  document.getElementById('today').textContent =
    today.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

  const done = loadData()[dateKey(today)] || [];
  document.querySelectorAll('.habit').forEach(btn => {
    btn.setAttribute('aria-pressed', done.includes(btn.dataset.habit));
  });
}

document.querySelectorAll('.habit').forEach(btn => {
  btn.addEventListener('click', () => {
    toggleHabit(dateKey(new Date()), btn.dataset.habit);
    render();
  });
});

// 앱을 켜 둔 채 자정이 지나도, 다시 볼 때 오늘 날짜로 갱신
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render();
});

// 브라우저가 저장 공간을 함부로 지우지 않도록 요청 (지원할 때만, 거절돼도 앱은 정상 동작)
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist();
}

console.assert(dateKey(new Date(2026, 0, 5)) === '2026-01-05', 'dateKey 날짜 형식 오류');

render();

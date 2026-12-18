// 저장 형식: { "2026-12-18": ["walk", "read"], ... }  날짜별로 한 습관 목록
const STORAGE_KEY = 'habit-checker';

// 휴대폰 현지 시간 기준 "YYYY-MM-DD" (toISOString은 영국 시간이라 한국 오전 9시 전엔 어제가 됨)
function dateKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const BROKEN_KEY = 'habit-checker-broken';
const LAST_BACKUP_KEY = 'habit-checker-last-backup';         // 마지막으로 내보낸 날짜 "YYYY-MM-DD"
const BEFORE_IMPORT_KEY = 'habit-checker-before-import';     // 가져오기 직전 기록 (실수로 덮어썼을 때 대비)
const HABITS = ['walk', 'read', 'study'];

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

// "마지막 백업: 3일 전" 문구. last는 "YYYY-MM-DD" 또는 null
function lastBackupText(last, today) {
  if (!last) return '마지막 백업: 아직 없음';
  const days = Math.round((keyToDate(dateKey(today)) - keyToDate(last)) / 86400000);
  return `마지막 백업: ${days === 0 ? '오늘' : `${days}일 전`}`;
}

// 가져온 백업 파일 내용 검사. 문제가 있으면 이유(문자열), 괜찮으면 null
function backupError(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '기록 형식이 아닙니다.';
  for (const [key, done] of Object.entries(data)) {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(key) && dateKey(keyToDate(key)) === key;   // 2026-02-31 같은 날짜 거름
    if (!validDate) return `날짜가 올바르지 않습니다: ${key}`;
    const validList = Array.isArray(done) && done.every(h => HABITS.includes(h)) && new Set(done).size === done.length;
    if (!validList) return `${key}의 습관 목록이 올바르지 않습니다.`;
  }
  return null;
}

// 기록이 있는 날짜들(체크 1개 이상), 오래된 순
function recordedDates(data) {
  return Object.keys(data).filter(k => Array.isArray(data[k]) && data[k].length > 0).sort();
}

// "2026-12-01 ~ 2026-12-18 (15일)" 또는 "기록 없음"
function rangeText(data) {
  const dates = recordedDates(data);
  return dates.length ? `${dates[0]} ~ ${dates[dates.length - 1]} (${dates.length}일)` : '기록 없음';
}

// 가져오기 확인 창 문구. 파일의 마지막 날짜가 지금 기록보다 이전이면 경고
function importMessage(fileData, currentData) {
  const lastOf = data => recordedDates(data).pop() || '';   // 기록 없으면 ''(가장 이른 값)
  let msg = `이 파일 내용으로 기록을 바꿀까요?\n\n파일: ${rangeText(fileData)}\n지금: ${rangeText(currentData)}`;
  if (lastOf(fileData) < lastOf(currentData)) msg += '\n\n⚠️ 파일이 지금 기록보다 오래됐어요.';
  return msg;
}

// 보관본이 있을 때만 보이는 링크들. 손상본은 여러 개일 수 있음(habit-checker-broken, habit-checker-broken-숫자)
function recoveryHTML() {
  const links = [];
  if (localStorage.getItem(BEFORE_IMPORT_KEY) !== null) {
    links.push('<button data-undo="1">직전 가져오기 되돌리기</button>');
  }
  const brokenKeys = Object.keys(localStorage).filter(k => k.startsWith(BROKEN_KEY)).sort();
  brokenKeys.forEach((key, i) => {
    const number = brokenKeys.length > 1 ? ` ${i + 1}` : '';
    links.push(`<button data-broken="${key}">손상된 기록 내보내기${number}</button>`);
  });
  return links.join('');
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

  document.getElementById('last-backup').textContent =
    lastBackupText(localStorage.getItem(LAST_BACKUP_KEY), today);
  document.getElementById('recovery').innerHTML = recoveryHTML();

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

// 파일 내보내기: 파일 공유가 되면 공유 시트(아이폰: "파일에 저장"), 안 되면 일반 다운로드.
// 사용자가 공유 시트를 그냥 닫으면 false
async function shareOrDownload(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
      // 그 밖의 공유 실패는 아래 다운로드로 넘어감
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

document.getElementById('export').addEventListener('click', async () => {
  const today = dateKey(new Date());
  const file = new File([JSON.stringify(loadData(), null, 2)], `habit-backup-${today}.json`,
    { type: 'application/json' });
  if (!(await shareOrDownload(file))) return;
  localStorage.setItem(LAST_BACKUP_KEY, today);
  render();
});

// 보관본 링크: 손상된 기록 내보내기 / 직전 가져오기 되돌리기
document.getElementById('recovery').addEventListener('click', async e => {
  const btn = e.target.closest('button');
  if (!btn) return;

  if (btn.dataset.broken) {
    // 원본 문자열 그대로 내보냄 (JSON이 아닐 수 있어 .txt). 보관본은 지우지 않음
    const key = btn.dataset.broken;
    await shareOrDownload(new File([localStorage.getItem(key)], `${key}.txt`, { type: 'text/plain' }));
    return;
  }

  const before = localStorage.getItem(BEFORE_IMPORT_KEY);
  if (before === null) return render();   // 다른 탭에서 이미 되돌린 경우
  let range = '';
  try { range = `\n가져오기 전 기록: ${rangeText(JSON.parse(before))}`; } catch {}
  if (!confirm(`가져오기 전 기록으로 되돌릴까요?${range}\n\n가져온 뒤에 체크한 내용은 사라집니다.`)) return;
  localStorage.setItem(STORAGE_KEY, before);
  localStorage.removeItem(BEFORE_IMPORT_KEY);   // 되돌렸으니 링크도 숨김
  monthOffset = 0;
  render();
  alert('되돌렸습니다.');
});

// 가져오기: 파일 고르기 -> 형식 검사 -> 확인 -> 지금 기록을 따로 보관한 뒤 교체
const importFile = document.getElementById('import-file');
document.getElementById('import').addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files[0];
  importFile.value = '';   // 같은 파일을 다시 골라도 change가 일어나게
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    alert('백업 파일을 읽을 수 없습니다. 내보내기로 만든 .json 파일인지 확인해 주세요.');
    return;
  }
  const error = backupError(data);
  if (error) {
    alert(`가져올 수 없는 파일입니다.\n${error}`);
    return;
  }
  if (!confirm(importMessage(data, loadData()))) return;

  const current = localStorage.getItem(STORAGE_KEY);
  if (current !== null) localStorage.setItem(BEFORE_IMPORT_KEY, current);
  saveData(data);
  monthOffset = 0;
  render();
  alert('가져오기를 마쳤습니다.');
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

// 서비스 워커 등록 (오프라인 실행용). https 또는 localhost에서만 동작
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

console.assert(dateKey(new Date(2026, 0, 5)) === '2026-01-05', 'dateKey 날짜 형식 오류');

render();

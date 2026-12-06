# 🏆 루미큐브 대회 토너먼트 및 실시간 우승자 맞히기·추첨 웹앱

학교 루미큐브 대회에서 **예선·결승 대진표 관리**, **QR 코드로 실시간 우승자 맞히기 참여**, **정답자 무작위 추첨**, **현장 효과음·배경음악 연출**을 한곳에서 운영하는 웹앱입니다.

- 빌드 과정이 없는 정적 웹앱입니다. (`index.html` + JavaScript 모듈)
- 백엔드 키를 넣지 않으면 **로컬 테스트 모드**(localStorage)로 자동 실행됩니다. 별도 설정 없이 사용할 수 있습니다.
- Firebase Firestore 또는 Supabase 중 하나를 `config.js`에 설정하면 여러 학생의 스마트폰 제출 내역이 관리자 PC에 실시간으로 집계됩니다.

---

## 1. 바로 실행하기 (로컬)

> 인터넷 연결이 필요합니다. Tailwind CSS, Pretendard 글꼴, canvas-confetti, QRCode.js를 CDN에서 불러옵니다.

ES 모듈을 사용하므로 파일을 더블클릭(`file://`)하지 말고 **간단한 웹 서버**로 실행하세요.

```bash
# 이 폴더에서 (macOS / Linux 기본 Python)
python3 -m http.server 8000
```

- 관리자 화면: <http://localhost:8000/>
- 학생 참여 화면: <http://localhost:8000/?mode=guess>

Node.js가 있다면 `npx serve .` 같은 다른 정적 서버를 써도 됩니다.

### 같은 브라우저에서 바로 테스트

- 관리자 화면 오른쪽 위 **「학생 참여 화면 미리보기」** 버튼을 누르면 같은 창에서 학생 참여 화면으로 전환됩니다. 상단 보라색 바에서 **관리자 대시보드로 돌아가기**, **테스트용 기기 잠금 해제**를 사용할 수 있습니다.
- 다른 탭에서 `?mode=guess`를 열어도 됩니다. 로컬 모드에서도 같은 브라우저의 탭끼리는 `BroadcastChannel` + `storage` 이벤트로 **실시간 동기화**됩니다.
- 로컬 모드는 **그 브라우저 안에서만** 데이터가 공유됩니다. 실제 행사에서 학생 휴대폰으로 참여하려면 아래 3절의 안내에 따라 백엔드를 연결하세요.

---

## 2. 학생 참여 화면 열기 (`?mode=guess`)

- 관리자 화면의 **우승자 맞히기 QR**(헤더 위젯 또는 2번 탭)을 프로젝터에 크게 띄우면 학생들이 스마트폰 카메라로 QR 코드를 찍어 참여합니다.
- QR에는 `현재 주소 + ?mode=guess`가 들어갑니다.
  - `localhost` 주소는 휴대폰에서 열리지 않습니다. 같은 Wi-Fi에서 테스트할 때는 PC의 IP 주소(예: `http://192.168.0.12:8000/`)로 관리자 화면을 여세요.
  - 실제 행사에서는 GitHub Pages, Netlify, Vercel, Firebase Hosting 등에 이 폴더를 그대로 올리고, 필요하면 `config.js`의 `publicUrl`에 공개 주소를 넣으세요.
- 학생은 **반(숫자) · 번호(숫자) · 이름**을 입력하고, 결승 진출자 4명(이름만 표시) 중 1명을 골라 **참여 확인 제출**을 누릅니다.
- **1인 1회 참여를 위한 중복 방지**
  1. DB 문서 ID를 `c{반}_n{번호}`(예: `c3_n12`)로 만들어 같은 반·번호의 두 번째 제출을 막습니다.
  2. 제출하면 브라우저 localStorage에 세션 ID와 함께 잠금이 저장되어, 새로 고침하거나 QR 코드를 다시 찍어도 입력 화면 대신 **본인의 참여 내역**과 안내 문구 「1인당 1회만 참여할 수 있습니다.」가 포함된 완료 화면이 표시됩니다.
  - 관리자가 해당 학생의 기록을 삭제하면 해당 기기의 잠금도 자동으로 풀립니다.
  - **전체 참여 초기화**를 누르면 새 세션 ID가 발급되어 모든 기기의 잠금이 한꺼번에 풀립니다.

---

## 3. 백엔드 연동 가이드

`config.js`의 `provider`와 키를 설정하면 됩니다. 키가 비어 있거나 연결에 실패하면 자동으로 로컬 모드로 전환되며 헤더에 **로컬 모드 실행 중**이 표시됩니다. 연결되면 **실시간 클라우드 동기화 연결됨**이 표시됩니다.

```js
// config.js
export const CONFIG = {
  provider: 'firebase',          // 'local' | 'firebase' | 'supabase'
  eventId: 'rummikub-2026',      // 행사마다 바꾸면 데이터가 분리됩니다
  publicUrl: '',                 // QR 주소를 고정하고 싶을 때만
  firebase: { apiKey: '...', authDomain: '...', projectId: '...', storageBucket: '...', messagingSenderId: '...', appId: '...' },
  supabase: { url: '', anonKey: '' },
};
```

### 3-A. Firebase Firestore

1. <https://console.firebase.google.com>에서 **프로젝트 추가**를 누릅니다. (Google 애널리틱스는 꺼도 됩니다.)
2. 왼쪽 메뉴 **빌드 → Firestore Database → 데이터베이스 만들기**를 누릅니다. 위치는 `asia-northeast3 (서울)`을 권장합니다.
3. **프로젝트 설정(톱니바퀴) → 일반 → 내 앱 → 웹 앱(</>) 추가**를 누르고, 화면에 나온 `firebaseConfig` 값을 `config.js`의 `firebase`에 붙여 넣습니다.
4. `provider: 'firebase'`로 바꿉니다.
5. **Firestore → 규칙** 탭에 아래 규칙을 붙여 넣고 **게시**합니다.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // 대회 상태 문서: rummikub/{eventId}
    match /rummikub/{eventId} {
      allow read, write: if true;

      // 학생 참여 문서: rummikub/{eventId}/guesses/c{반}_n{번호}
      match /guesses/{guessId} {
        allow read: if true;
        allow create: if guessId.matches('c[0-9]+_n[0-9]+')
                      && request.resource.data.id == guessId
                      && get(/databases/$(database)/documents/rummikub/$(eventId)).data.guessOpen != false;
        allow update: if false;   // 제출 후 수정 불가
        allow delete: if true;    // 관리자 개별 삭제 / 전체 초기화
      }
    }
  }
}
```

데이터 구조

| 경로 | 내용 |
| --- | --- |
| `rummikub/{eventId}` | 팀별 선수 이름, 부전승, 팀별 우승, 최종 우승, 참여 진행/마감, 세션 ID |
| `rummikub/{eventId}/guesses/{c3_n12}` | 반, 번호, 이름, 예상 우승자, 제출 시각, 세션 ID |

### 3-B. Supabase

1. <https://supabase.com>에서 **New project**를 만듭니다. (Region: Northeast Asia (Seoul) 권장)
2. **SQL Editor**에서 아래 SQL을 실행합니다.

```sql
-- 대회 상태
create table if not exists public.rk_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

-- 학생 참여 (event_id + c{반}_n{번호}가 기본 키 → 같은 반·번호 중복 차단)
create table if not exists public.rk_guesses (
  event_id text not null,
  id text not null,
  data jsonb not null,
  created_at timestamptz default now(),
  primary key (event_id, id)
);

alter table public.rk_state enable row level security;
alter table public.rk_guesses enable row level security;

create policy "rk_state select" on public.rk_state for select using (true);
create policy "rk_state insert" on public.rk_state for insert with check (true);
create policy "rk_state update" on public.rk_state for update using (true);

create policy "rk_guesses select" on public.rk_guesses for select using (true);
create policy "rk_guesses insert" on public.rk_guesses for insert with check (id ~ '^c[0-9]+_n[0-9]+$');
create policy "rk_guesses delete" on public.rk_guesses for delete using (true);
-- update 정책은 만들지 않습니다 (제출 후 수정 불가)

-- 실시간 변경 알림 켜기
alter publication supabase_realtime add table public.rk_state, public.rk_guesses;
```

3. **Project Settings → API**에서 `Project URL`과 `anon public` 키를 복사해 `config.js`의 `supabase.url`, `supabase.anonKey`에 넣습니다.
4. `provider: 'supabase'`로 바꿉니다.

### 보안 참고

학교 행사용으로 **로그인 없이** 바로 사용할 수 있도록 설계되어 규칙상 누구나 대회 상태를 바꾸거나 기록을 지울 수 있습니다. 관리자 주소(`?mode=guess`가 없는 주소)는 학생에게 공유하지 말고, 행사가 끝나면 Firestore 규칙을 `allow read, write: if false;`로 바꾸거나 Supabase 정책을 지우세요. 더 엄격하게 하려면 Firebase Authentication / Supabase Auth로 관리자만 쓰기 권한을 갖도록 규칙을 바꾸면 됩니다.

---

## 4. 기능 요약

### 관리자 헤더 (한 줄)
- 왼쪽: 프로그램 제목(한 줄 고정) + 동기화 상태(실시간 클라우드 동기화 연결됨 / 로컬 모드 실행 중)
- 오른쪽: **초기화** · **효과음 켜짐/꺼짐** · **배경음악 켜짐/꺼짐** · **배경음악 넣기** · **축하 음원** · **우승자 맞히기 QR 위젯**(미니 QR + 진행 중/마감 배지, 클릭 시 크게 보기) · **학생 참여 화면 미리보기**
- 배경음악 넣기 / 축하 음원: MP3, WAV, M4A, MP4, MOV 등 오디오·영상 파일을 불러오면 **IndexedDB에 자동 저장**되어 새로 고침 후에도 유지됩니다. 파일을 불러온 뒤 버튼을 다시 누르면 다른 파일로 바꾸거나 기본 소리로 되돌릴 수 있습니다.

### 탭 1 · 🏆 토너먼트 대진표
- A·B·C팀 각 4명 이름 입력, 선수별 **우승 선택** 버튼(처음에는 모두 미선택). 팀별 우승자는 결승에 자동 진출합니다. 다시 누르면 선택이 해제됩니다.
- 부전승 진출자 1명의 이름을 입력할 수 있습니다.
- 최종 결승전(4인 개인전)은 **학생 이름만** 표시합니다. 최종 우승 확정을 누르면 「🏆 최종 우승! 🏆」 축하 창이 열리고 축포와 축하 음원이 재생됩니다.

### 탭 2 · 📱 우승자 맞히기 QR 및 현황
- QR 카드, QR 크게 보기, **참여 마감하기**(쿵! 쿵! 쿵! 3·2·1 카운트다운 → 「참여가 마감되었습니다!」 + 최종 참여 인원) / **참여 다시 열기**
- 결승 진출자별 득표 수·득표율 막대, 참여자 명단(반 → 번호 → 이름 자동 정렬), 결승 진출자별 필터, 반·번호·이름 검색, 개별 삭제(해당 학생 잠금 자동 해제)
- 관리자 테스트 도구: **테스트 더미 30명 추가**, **전체 참여 초기화**(기록 삭제 + 새 세션 ID)

### 탭 3 · 🎁 우승자 맞히기 추첨
- 추첨 인원 기본 20명, − / + 버튼, 직접 입력(1~100명), 빠른 선택(5·10·15·20·30명)
- 정답자가 설정 인원보다 적으면 안내 문구를 띄우고 정답자 전원을 추첨합니다.
- **OO명 랜덤 추첨 시작!** → 「행운의 당첨자를 뽑는 중...」 + 스네어 드럼롤 + 3·2·1 + 이름이 빠르게 바뀌는 연출
- 당첨자 카드는 처음에 이름이 가려져 있으며, 카드 또는 **다음 1명 공개** / **모두 공개** 버튼을 누르면 카드가 뒤집히며 작은 축포와 축하 음원과 함께 이름이 공개됩니다.
- 공개 현황(X / Y명), 추첨 순 / 반·번호 순 정렬, 명단 복사

### 효과음 및 배경음악 (Web Audio API로 직접 생성)
- **배경음악**: 시상식·갈라 스타일(스트링 패드, 브라스, 팀파니, 벨 아르페지오, 리버브)을 실시간으로 만들어 무한 반복합니다. 불러온 파일이 있으면 그 파일을 반복 재생합니다.
- **효과음**: 묵직한 "쿵!" 카운트다운, "두구두구두구" 스네어 드럼롤 + 심벌
- **축하 음원**(4곳: 팀별 우승 선택, 최종 우승, 추첨 완료, 당첨자 공개): 불러온 파일이 있으면 그 파일을 먼저 재생하고, 없으면 박수 + "우와~!" 환호성 + 축포 소리를 합성해 재생합니다.
- **오디오 덕킹**: 카운트다운·드럼롤·축하 음원이 나오는 동안 배경음악의 음량이 부드럽게 줄었다가 끝나면 원래 음량으로 돌아옵니다.
- 브라우저 자동재생 정책 때문에 **화면을 한 번 누른 뒤**부터 소리가 납니다.
- 학생 참여 화면에도 배경음악이 나오며, 오른쪽 위 스피커 버튼으로 끌 수 있습니다.

---

## 5. 파일 구조

```
index.html          화면 뼈대 + CDN 라이브러리
config.js           백엔드 설정 (local / firebase / supabase)
css/styles.css      글래스모피즘 테마, 애니메이션
js/strings.ko.js    ★ JavaScript에서 사용하는 모든 한국어 UI 문구
js/main.js          시작점, 화면 전환, 이벤트 연결
js/admin.js         관리자 헤더 · 3개 탭 · 모달 · 카운트다운/추첨 연출
js/guess.js         학생 참여 화면
js/store.js         실시간 저장소 (Firestore / Supabase / localStorage 자동 전환)
js/audio.js         사운드 엔진 (BGM, 효과음, 덕킹)
js/idb.js           IndexedDB 음원 파일 저장
js/ui.js            토스트, 확인 창, 축포, QR
js/dom.js           DOM 갱신 도우미, 아이콘
```

## 6. 자주 묻는 질문

- **헤더에 계속 "로컬 모드 실행 중"이 떠요.** → `config.js`의 `provider`와 키를 확인하세요. 브라우저 개발자 도구 콘솔에 연결 실패 원인이 경고로 표시됩니다 (Firestore 규칙, Supabase 정책·테이블 이름 등).
- **휴대폰에서 QR 코드를 찍어도 화면이 열리지 않아요.** → QR 주소가 `localhost`인지 확인하세요. PC IP 주소나 배포 주소로 접속하거나 `publicUrl`을 설정하세요.
- **소리가 안 나요.** → 화면을 한 번 클릭하세요. 헤더의 효과음/배경음악 버튼이 켜져 있는지도 확인하세요.
- **새 대회를 시작하려면?** → 헤더 **초기화**(대진표) + 2번 탭 **전체 참여 초기화**(참여 기록)를 누르거나, `config.js`의 `eventId`를 바꾸세요.

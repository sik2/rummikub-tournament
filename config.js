/**
 * 백엔드 설정 파일
 * ------------------------------------------------------------
 * provider: 'local' | 'firebase' | 'supabase'
 *  - 'local'    : 이 브라우저의 localStorage만 사용 (테스트용)
 *  - 'firebase' : Firebase Firestore 실시간 동기화
 *  - 'supabase' : Supabase Realtime 실시간 동기화
 *
 * 키가 비어 있거나 연결에 실패하면 에러 없이 자동으로 로컬 테스트 모드로 실행됩니다.
 * 자세한 설정 방법은 README.md 의 「백엔드 연동 가이드」를 참고하세요.
 */
export const CONFIG = {
  provider: 'local',

  // 대회(이벤트) 구분용 ID. 행사마다 바꾸면 데이터가 분리됩니다.
  eventId: 'rummikub-2026',

  // QR 코드에 넣을 주소 (비워 두면 현재 주소 + ?mode=guess 를 자동 사용)
  // 예: 'https://my-school.github.io/rummikub/'
  publicUrl: '',

  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  },

  supabase: {
    url: '',      // 예: 'https://xxxx.supabase.co'
    anonKey: '',  // Project Settings → API → anon public key
  },
};

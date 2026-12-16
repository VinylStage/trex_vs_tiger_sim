# 방송 채팅 연동 준비 가이드

방송 모드(`/studio/`)가 치지직, YouTube, SOOP 채팅을 읽으려면 운영자가 먼저 플랫폼마다 개발자 앱(또는 키)을 만들고, Cloudflare에 비밀값을 넣어야 한다. 이 문서는 그 순서와 확인 방법이다. 구조와 이유는 [ADR-0009](adr/0009-stateless-chat-functions.md), 서버 쪽 설정 값은 [DEPLOYMENT.md](DEPLOYMENT.md#pages-functions-apichat-streamer-chat)에 있다.

- 비용: 세 플랫폼 개발자 등록, Google Cloud API 키, Cloudflare Pages Functions(하루 10만 요청 무료 한도 안) 모두 무료다. 결제 수단을 등록할 필요가 없다.
- 범위: 방송 모드는 실서비스 배포에서 빠져 있다(#391). 아래 설정은 모두 **프리뷰 주소** 기준이다.
- 화면 이름: 각 플랫폼의 메뉴 이름은 2026-12-16에 읽은 공식 문서 기준이다. 로그인 뒤 화면은 직접 확인하지 못했으므로 이름이 조금 다를 수 있다.

## 목차

1. [시험용 주소 정하기](#1-시험용-주소-정하기)
2. [치지직 개발자 앱](#2-치지직-개발자-앱)
3. [SOOP 개발자 앱](#3-soop-개발자-앱)
4. [YouTube API 키](#4-youtube-api-키)
5. [Cloudflare 비밀값](#5-cloudflare-비밀값)
6. [연결 확인 순서](#6-연결-확인-순서)
7. [광고 조항 문의](#7-광고-조항-문의)
8. [문제 해결](#8-문제-해결)

## 1. 시험용 주소 정하기

로그인 뒤 돌아올 주소(리디렉션 URL)는 플랫폼 앱에 정확히 등록해야 하고, 주소가 바뀌면 다시 등록해야 한다. 그래서 브랜치 이름으로 고정되는 Cloudflare 프리뷰 별칭 주소 하나를 시험용으로 쓴다.

| 항목             | 값                                                         |
| ---------------- | ---------------------------------------------------------- |
| 시험 브랜치      | `test/397-stream-chat` (Claude가 `main` 기준으로 유지)     |
| 시험 주소        | `https://test-397-stream-chat.trex-vs-tiger-sim.pages.dev` |
| 방송 모드 페이지 | `<시험 주소>/studio/`                                      |

아래에서 `<시험 주소>`는 이 주소를 뜻한다. 다른 주소를 쓰려면 2~4절의 등록 값을 모두 그 주소로 바꾼다.

## 2. 치지직 개발자 앱

공식 문서: [치지직 Open API](https://chzzk.gitbook.io/chzzk) (Authorization, Session, 참고사항)

1. [치지직 개발자 센터](https://developers.chzzk.naver.com)에 네이버 계정으로 로그인한다.
2. 애플리케이션을 등록한다.
   - 애플리케이션 ID와 이름에 `chzzk`, `치지직`, `naver`, `네이버` 같은 공식 서비스명을 넣을 수 없다. 예: `tvt-stream-vote`
   - 로그인 리디렉션 URL: `<시험 주소>/api/chat/chzzk/callback` (끝의 `/` 없이, 한 글자도 다르면 로그인이 실패한다)
   - API Scope: **채팅 메시지 조회**만 고른다. 쓰기 권한은 쓰지 않는다.
3. 등록 뒤 보이는 **Client ID**와 **Client Secret**을 5절에서 Cloudflare에 넣는다. Secret은 채팅이나 문서, 저장소에 붙이지 않는다.

주의:

- 최근 90일 동안 API 사용량이 0인 애플리케이션은 삭제된다. 등록만 하고 오래 두면 다시 만들어야 한다.
- 브라우저에서 치지직 채팅 소켓에 바로 붙을 수 있는지는 아직 확인되지 않았다(ADR-0009). 6절에서 처음 확인한다.

## 3. SOOP 개발자 앱

공식 문서: [SOOP Developers](https://developers.sooplive.com) (API › 인증 및 토큰, Chat SDK)

1. SOOP Developers에 방송할 SOOP 계정으로 로그인한다. 채팅은 **로그인한 스트리머 본인 방송**만 읽을 수 있다.
2. 애플리케이션을 등록하고 Redirect URI를 `<시험 주소>/api/chat/soop/callback`로 정한다. SOOP 로그인은 요청마다 주소를 받지 않고 앱에 저장된 Redirect URI 하나로만 돌아오므로, 앱 하나가 주소 하나를 맡는다.
3. 동의 항목(Scope) `broad_access_chatinfo`(채팅 메시지 조회 및 보내기)를 신청한다. 신청서에 회사(또는 개인) 이름, 서비스 주소, 개인정보 처리방침 주소를 적는 칸이 있다. 서비스 주소는 `https://trex-vs-tiger.vinylims.com`, 개인정보 처리방침은 `https://trex-vs-tiger.vinylims.com/privacy/`를 쓴다. 승인까지 시간이 걸릴 수 있다.
4. **Client ID**와 **Client Secret**을 5절에서 Cloudflare에 넣는다.

주의:

- SOOP 로그인은 OAuth `state`를 공식 지원하지 않는다. 대신 로그인 버튼을 누른 브라우저에만 10분짜리 쿠키를 두고, 그 쿠키가 있을 때만 로그인 결과를 받는다(ADR-0009 5항).
- SOOP 채팅은 SOOP가 배포하는 Chat SDK 스크립트로 연결한다. 스크립트가 바뀌면 안전을 위해 연결이 멈추고 'SOOP 연결 모듈' 문제로 표시된다. Claude가 바뀐 내용을 확인한 뒤 해시를 갱신한다([DEPLOYMENT.md › SOOP Chat SDK](DEPLOYMENT.md#soop-chat-sdk)).

## 4. YouTube API 키

YouTube는 서버 함수를 쓰지 않고, 방송 모드 페이지에 스트리머 본인의 API 키를 넣어 공개 실시간 채팅을 읽는다. 키 하나는 하루 10,000 단위를 쓰고, 투표 창이 열린 동안 5초마다 읽으면 하루 약 2.8시간 분량이다.

1. [Google Cloud 콘솔](https://console.cloud.google.com)에서 새 프로젝트를 만든다(예: `tvt-stream`). 결제 계정은 연결하지 않는다.
2. **API 및 서비스 › 라이브러리**에서 **YouTube Data API v3**를 사용 설정한다.
3. **API 및 서비스 › 사용자 인증 정보 › 사용자 인증 정보 만들기 › API 키**로 키를 만든다.
4. 키 제한을 건다.
   - 애플리케이션 제한사항: **웹사이트**, 허용 주소 `https://test-397-stream-chat.trex-vs-tiger-sim.pages.dev/*`
     사이트는 다른 도메인으로 요청할 때 주소의 경로를 빼고 보내므로(`Referrer-Policy: strict-origin-when-cross-origin`), `/studio/*`처럼 경로까지 적으면 키가 거부된다.
   - API 제한사항: **YouTube Data API v3**만 허용
5. 키는 방송 모드 페이지의 YouTube 칸에 직접 넣는다. Cloudflare에는 넣지 않는다.

## 5. Cloudflare 비밀값

1. Cloudflare 대시보드 › **Workers & Pages** › `trex-vs-tiger-sim` › **Settings** › **Variables and Secrets**
2. 환경을 **Preview**로 고르고, 아래 다섯 개를 **Secret** 형식으로 추가한다. **Production**에는 넣지 않는다.

   | 이름                  | 값                                                               |
   | --------------------- | ---------------------------------------------------------------- |
   | `CHAT_COOKIE_KEY`     | 터미널에서 `openssl rand -base64 32`로 만든 값(32바이트, base64) |
   | `CHZZK_CLIENT_ID`     | 2절의 Client ID                                                  |
   | `CHZZK_CLIENT_SECRET` | 2절의 Client Secret                                              |
   | `SOOP_CLIENT_ID`      | 3절의 Client ID                                                  |
   | `SOOP_CLIENT_SECRET`  | 3절의 Client Secret                                              |

3. 비밀값은 다음 배포부터 적용된다. 넣은 뒤 Claude에게 알려 주면 시험 브랜치를 다시 배포한다.

`CHAT_COOKIE_KEY`를 바꾸면 이미 로그인한 연결이 모두 풀린다(다시 로그인하면 된다). 플랫폼 하나의 값이 없으면 그 플랫폼만 '설정 안 됨'으로 표시되고 나머지는 동작한다.

## 6. 연결 확인 순서

시험 주소에 채팅 패널(#403)이 배포된 상태에서 한다. 각 단계는 실제 호출 결과로만 '된다'고 기록한다.

1. 서버 함수 설정 확인(로그인 전). 터미널에서:

   ```sh
   curl -s -X POST -H 'Origin: https://test-397-stream-chat.trex-vs-tiger-sim.pages.dev' https://test-397-stream-chat.trex-vs-tiger-sim.pages.dev/api/chat/chzzk/session
   curl -s -X POST -H 'Origin: https://test-397-stream-chat.trex-vs-tiger-sim.pages.dev' https://test-397-stream-chat.trex-vs-tiger-sim.pages.dev/api/chat/soop/token
   ```

   둘 다 `{"error":"login"}`이면 비밀값이 들어간 것이다. `{"error":"not-configured"}`면 5절을 다시 본다.

2. 준비: `/studio/`에서 '방송 화면 열기'로 방송 화면을 띄우고, 승부 결정을 '의견 픽'으로 골라 대회를 시작한다. 경기 소개 단계에서 '채팅 예측' 칸의 '예측 열기'를 누르면 투표가 열린다(플랫폼이 하나 이상 연결돼 있어야 한다). 시청자는 채팅에 `1`, `2` 또는 종 이름만 쓴다.
   치지직: 치지직에서 방송을 켠 뒤 '채팅 예측' 칸의 치지직 '로그인' → 돌아온 뒤 '연결됨' 표시 → '예측 열기' → 다른 계정으로 채팅에 `1` 입력 → 치지직 줄과 합계 1, 방송 화면 '시청자 예측' 줄 확인 → 마감 뒤 '채팅 결과로 예측'을 눌러 그 쪽이 이기는지 확인.
3. SOOP: SOOP 방송을 켠 상태에서 같은 순서. 방송 전이면 '방송 시작 대기'로 표시되고, 방송을 켜면 스스로 연결된다.
4. YouTube: 실시간 스트림(일부 공개 가능)을 만든 뒤 방송 주소와 4절의 키를 넣고 '연결'. '확인됨 · 예측 중에만 읽음'이 나오면 같은 순서. 할당량을 아끼려고 투표가 열린 동안에만 채팅을 읽는다.
5. 다중 송출: 세 플랫폼을 함께 연결하고 각 플랫폼에서 한 표씩 넣어 합계 3을 확인한다.

결과(된 것, 안 된 것, 화면에 나온 문구)는 Claude에게 그대로 전달한다.

## 7. 광고 조항 문의

치지직 개발자 이용약관(13항)과 SOOP 개발자 약관(11-2조)은 API를 쓰는 앱에 동의 없이 광고나 수익화를 붙이는 것을 막는다. 방송 모드 페이지에는 광고가 없지만, 같은 사이트의 다른 페이지에는 광고가 붙을 예정이다(ADR-0009 8항). 실서비스에 열기 전에 두 플랫폼에 서면으로 묻는다.

> 개발자 앱의 리디렉션 주소와 API 사용은 광고가 없는 방송 모드 페이지(`/studio/`)에서만 일어납니다. 같은 도메인의 다른 페이지(시뮬레이터)에 광고를 게재하는 것이 약관의 광고·수익화 제한에 해당하는지 확인을 부탁드립니다.

답이 '도메인 전체'면 방송 모드를 광고 없는 별도 주소로 옮긴다.

## 8. 문제 해결

| 화면 또는 응답                       | 원인과 조치                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| `not-configured` / '설정 안 됨'      | 5절 비밀값이 Preview에 없거나, 넣은 뒤 다시 배포하지 않음                                     |
| 치지직 로그인 뒤 오류 페이지         | 2절 리디렉션 URL이 `<시험 주소>/api/chat/chzzk/callback`와 다름                               |
| `?chat=chzzk-denied` / `soop-denied` | 로그인 버튼을 누른 지 10분이 지났거나 다른 브라우저에서 돌아옴. 같은 브라우저에서 다시 로그인 |
| `?chat=chzzk-failed` / `soop-failed` | 코드 교환 실패. Client Secret 오타 또는 Scope 미승인                                          |
| 치지직 `scope`                       | 앱에 '채팅 메시지 조회' Scope가 없음                                                          |
| SOOP '방송 시작 대기'                | 로그인한 계정의 방송이 꺼져 있음. 방송을 켜면 자동 연결                                       |
| SOOP 'SOOP 연결 모듈'                | SDK 파일이 바뀌어 차단됨. Claude에게 해시 갱신 요청                                           |
| YouTube 키 오류                      | 4절 웹사이트 제한 주소가 시험 주소와 다르거나 API 제한에 YouTube Data API v3가 없음           |
| YouTube 할당량                       | 그날 10,000 단위를 다 씀. 다음 날(태평양 시간 자정) 초기화                                    |

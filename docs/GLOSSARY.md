# Korean glossary

> **한국어 요약**
>
> - 한국어 화면은 종마다 이름 두 개만 씁니다. **전체 이름**(종 선택 목록, 종 도감, 소개 문장)과 **짧은 이름**(마리 수와 함께 쓰는 곳, 추천 대결, 결과, 동물 최강전, 공유)입니다. 티라노사우루스의 짧은 이름은 **티렉스**입니다. 한국어 화면에 "T-Rex"와 "티라노"는 쓰지 않습니다.
> - 행동 이름: 처음 실행은 "시뮬레이션 실행", 같은 대결을 새 시드로 다시 돌리는 버튼은 "다시 실행", 실시간 대결에서 한 판을 새로 시작하는 버튼은 "새 판"입니다. 결과를 보내는 것은 "결과 공유", 설정만 보내는 것은 "설정 링크 복사"와 "설정 코드 복사"입니다.
> - `tests/glossary.test.ts`가 한국어 사전, 추천 대결, 동물 최강전 문구, 한국어 설명 페이지를 검사합니다. 패치 노트는 당시 기록이라 고치지 않습니다.

The Korean UI names each species and each action one way (#339, audit F-12). `tests/glossary.test.ts` enforces the species rules on the Korean dictionaries (`src/i18n/ko.ts`, `src/share/messages-ko.ts`, `src/ui/cup/cup-words.ts`), the Korean preset names and notes (`src/sim/free/presets.ts`), the species guide entries (`src/content/species-guide.ts`) and the Korean explainer pages (`/guide/`, `/model/`, `/parameters/`). Patch notes are a record of what was said at the time and stay as written.

## Species

Each species has a **full name** and a **short name**.

- The full name (`species.<id>` in `ko.ts`) is used where the species is introduced: the species picker, the species guide, the lobby's side labels and the intro and FAQ prose.
- The short name (`species.<id>.one` / `.other`) is used wherever a count goes with it or space is tight: verdicts, cards, result pages, the share text and card, preset names, the cup, the live bar.

| Species id    | Full name            | Short name     |
| ------------- | -------------------- | -------------- |
| `trex`        | 티라노사우루스       | 티렉스         |
| `wolf`        | 회색늑대             | 늑대           |
| `hyena`       | 점박이하이에나       | 하이에나       |
| `mammoth`     | 털매머드             | 매머드         |
| `elephant`    | 아프리카코끼리       | 코끼리         |
| `buffalo`     | 아프리카물소         | 물소           |
| `raptor`      | 유타랍토르           | 유타랍토르     |
| `spinosaurus` | 스피노사우루스       | 스피노사우루스 |
| others        | 불곰, 호랑이, 사자 … | same as full   |

Not used in Korean text: "T-Rex" (the English short name), "티라노", "스피노". "랩터" stays only as the everyday word for the dromaeosaurid group in explanatory prose ("가장 큰 랩터였지만"), never as a species name. The product name is "티렉스 대 호랑이" in Korean and "T-Rex vs Tiger" in English; bilingual page titles keep both.

## Actions

| Action                                          | Korean label    | Where                           |
| ----------------------------------------------- | --------------- | ------------------------------- |
| Run a batch                                     | 시뮬레이션 실행 | Run button (`run.start`)        |
| Run the same match-up again with a new seed     | 다시 실행       | Simple result (`simple.again`)  |
| Start a new single battle in Live battle        | 새 판           | Live battle (`live.newRun`)     |
| Share a finished result (link, image, text)     | 결과 공유       | Under the verdict, `/r/`        |
| Copy a link to the current settings (no result) | 설정 링크 복사  | App header (`share.copy`)       |
| Copy the settings as a code                     | 설정 코드 복사  | Advanced form (`free.copyCode`) |

"공유" means sending a result. Copying settings is "복사", because the receiver gets a set-up, not an outcome.

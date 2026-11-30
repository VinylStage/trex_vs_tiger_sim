# Species

> **한국어 요약**
>
> - 엔진은 두 역할로 여러 종을 다룹니다. **대형 동물**(`heavy.*`: 혼자 싸움, 선회 제한, 정면 공격 범위, 떨쳐내기, 매달린 무게로 감속)과 **무리 동물**(`pack.*`: 질주와 순항, 스태미나, 매달리기와 초당 피해, 사기와 도주)입니다. 파라미터는 22개 그대로이고 순서도 바뀌지 않았습니다.
> - 1차 카탈로그(8종): 대형 동물 = 티라노사우루스, 아프리카코끼리, 아프리카물소, 불곰 / 무리 동물 = 호랑이, 사자, 회색늑대, 점박이하이에나. 여기에 대형 동물 털매머드와, 양쪽 역할 모두에 멸종 인류 호모 에렉투스를 더했습니다(#47). 현생 인류와 가축은 다루지 않습니다.
> - 호모 에렉투스는 다른 동물과 같은 조건(옷 · 도구 · 무기 · 불 · 훈련 없음, 평균 성인의 신체 능력)으로 모델링한 사고 실험이며, 대결 배지 아래와 모델 · 파라미터 페이지에 실제 폭력을 묘사하거나 지지하지 않는다는 안내를 붙입니다. 체중만 화석 문헌 값(L)이고, 맨손 타격 힘은 현생 인류 측정에서 유도(D), 나머지는 추정(S)입니다.
> - 모든 기본값에 근거 수준(L 문헌, D 유도, S 추정, U 미검증)을 달았고, 시뮬레이터의 파라미터 표에도 표시합니다. 행동에 관한 값은 모든 종에서 추정입니다.
> - 종 상수 두 개: `hide`(무리에게 받는 피해 배율, 코끼리 0.3, 물소 · 불곰 0.5, 티라노사우루스 1)와 `radius`(무리 동물 몸 반경, 호랑이 · 사자 0.8 m, 하이에나 0.6 m, 늑대 0.5 m). 난수를 쓰지 않고, 티라노사우루스 · 호랑이에서는 정확히 항등이라 예전 공유 링크(v1)가 비트 단위로 같은 결과를 냅니다.
> - 야생에서 관찰된 대결(코끼리–사자, 물소–사자, 물소–하이에나, 불곰–늑대, 불곰–호랑이)에는 배지가 붙고, 티라노사우루스와의 대결은 “서로 만난 적 없는 종”으로 표시됩니다.
> - 종 도감 페이지(`/species/`)는 이 등록부에서 빌드할 때 만들어지며, 다른 어떤 종과도 시대가 겹치지 않는 종(지금은 유타랍토르와 스피노사우루스)에 "만약에" 표시를 붙입니다(#162). 티라노사우루스는 같은 시대의 트리케라톱스(#189)가 들어오면서 이 표시가 빠졌습니다.
> - 자유 대결 모델(#50)용으로 모든 종이 같은 개체 특성 20개와, 사회성 종(사자 · 늑대 · 하이에나 · 호모 에렉투스)만 쓰는 무리 버프 특성 6개를 갖습니다(§11). 기존 역할에 있던 값은 기존 등록부에서 그대로 읽고, 새 값에는 근거 수준과 범위를 달았습니다. 기존 엔진과 v1/v2 결과는 바뀌지 않습니다.
> - 북극곰(#184)은 기존 등록부에 없는 첫 종으로, 자유 대결에만 나옵니다(§4.11). 자체 근거표에서 바로 만들었고(몸무게 · 속도 L, 몸 반경은 몸무게에서 유도한 D, 나머지 행동 값은 불곰과 같은 S), 추천 대결 "북극곰 vs 불곰"이 쉬운 모드에 나옵니다. 클래식 모드와 기존 결과는 바뀌지 않습니다.
> - 하마(#186)도 자유 대결 전용입니다(§4.12). 몸무게와 걸음새는 문헌 값(L), 최고 속도와 무는 힘은 검증된 측정이 없어(U) 범위를 단 추정값(S)으로 바꿨고, 몸 반경은 몸무게에서 유도했습니다(D). 추천 대결 "코끼리 vs 하마"가 쉬운 모드에 나오고, "하마 vs 코뿔소"는 흰코뿔소(#187)와 함께 들어왔습니다.
> - 랩터 무리(#188)는 기존 등록부에 없는 첫 사회성 종으로, 기본 종은 유타랍토르입니다(§4.13). 몸무게는 문헌 값(L), 무는 힘과 매달렸을 때의 초당 피해는 데이노니쿠스 연구에서 유도한 값(D), 속도와 행동 값은 추정(S)입니다. 함께 사냥했는지는 논쟁 중이라 무리 버프 값은 협동이 전혀 없는 경우(0)부터 사자 무리의 기본값까지를 범위로 둔 추정입니다. 추천 대결 "랩터 무리 vs 티라노"(12 대 1)가 이탈 점검을 예외 없이 통과해 쉬운 모드에 나옵니다. 벨로키랍토르와 데이노니쿠스 변형은 나중에 다룹니다.
> - 흰코뿔소(#187)도 자유 대결 전용입니다(§4.14). 몸무게는 문헌 값(L), 최고 속도는 측정이 없어(U) 범위를 단 추정값(S)으로 바꿨고, 뿔은 해부 구조로만 다루며 뿔로 치는 힘은 추정(S), 몸 반경은 몸무게에서 유도했습니다(D). 추천 대결 "코끼리 vs 코뿔소"와 "하마 vs 코뿔소"가 쉬운 모드에 나옵니다.
> - 스피노사우루스(#185)도 자유 대결 전용이며, 물이 없는 "육상 대결"로만 나옵니다(§4.15). 몸무게와 무는 힘은 문헌 값(L)이고, 네 발 / 두 발 자세와 물속 생활 정도는 논쟁 중이라 속도 · 선회 · 행동 값은 범위를 넓게 잡은 추정값(S)입니다. 대결 화면과 종 도감에 "반수생, 육상 대결" 표시가 붙고, 추천 대결 "티라노 vs 스피노 (육상 대결)"가 쉬운 모드에 나옵니다.
> - 이탈 특성(#169, §11.6): 모델 버전 2부터 모든 종이 세 가지 이탈 특성을 갖습니다. 상대가 자기 몸무게의 몇 배 이상이면 "압도당했다"고 보는지(`threatRatio`), 그런 상대의 공격 범위 안에 얼마나 머물면 물러나는지(`threatTime`), 혼자 사는 종이 가까운 동료가 쓰러질 때 잃는 사기(`soloShock`)입니다. 먹이 크기 선호 연구에서 유도한 값(호랑이 · 사자 · 하이에나의 기준 배율, D) 말고는 모두 측정이 없는 추정(S)이고, 범위마다 민감도를 쟀습니다. 북극곰의 행동 값(질주 지속, 회복, 사기)도 불곰 값 대신 북극곰 연구에 맞춘 값으로 바꿨습니다. 모델 1 링크는 예전 값 그대로입니다. 이 특성은 **현실 모드**에서만 작동합니다. 기본값인 **끝까지 싸우기**(사고 실험)에서는 꺼져 있어 몸집 차이만으로 물러나지 않으며, 간단 모드와 모든 프리셋이 이 모드로 계산합니다(소유자 결정, 2026-11-16).
> - 자유 모델 5(#167, #72): 자유 대결의 호모 에렉투스는 맨손 공격의 사기 효과를 한 번만 줄이고(`intimidation` 1), 사기 행을 다시 근거를 찾아 0.45 / 0.65 / 0.85(추정)로 올렸습니다. 맨손 치명도는 더 높일 근거가 없어 그대로입니다(§4.10). 코끼리 · 아프리카물소 · 털매머드(코끼리에서 추정)는 무리 방어 특성을 갖습니다(§11.7).
> - 트리케라톱스(#189)도 자유 대결 전용입니다(§4.16). 몸무게는 문헌 값의 범위(L), 뛰는 속도와 뿔로 치는 힘은 측정할 수 없어 범위를 단 추정값(S)이고, 뿔의 위력은 물소 · 코뿔소와 같은 뾰족한 뿔 값을 씁니다. 무리 생활의 증거가 어린 개체 화석 한 곳 정도라 혼자 다니는 종으로 다룹니다. 티라노와 같은 시대 · 같은 곳에 살았고 티라노의 이빨 자국이 아문 뿔 화석이 있어, 추천 대결 "티라노 vs 트리케라톱스"는 "기록 있음" 태그를 달고 쉬운 모드에 나옵니다.

Source of truth: `src/sim/species.ts`. The parameter pages (`/parameters/#species`, `/en/parameters/#species`) repeat the presets and are checked against the registry by `tests/pages.test.ts`. The species guide (`/species/`, `/en/species/`, #162) is generated from the registries at build time and checked by `tests/species-page.test.ts` ([PAGES.md](PAGES.md#species-guide)); adding a species to `FREE_SPECIES` adds its section there, and the test then asks for its entry in `src/content/species-guide.ts` (scientific name and a short note, both languages). The research behind this document, including the phase-2 and deferred species and the change plan, is in [research/SPECIES.md](research/SPECIES.md).

## Contents

1. [Roles and parameters](#1-roles-and-parameters)
2. [Catalog](#2-catalog)
3. [Evidence tags and formulas](#3-evidence-tags-and-formulas)
4. [Parameter tables](#4-parameter-tables)
5. [Documented match-ups](#5-documented-match-ups)
6. [Compatibility rules](#6-compatibility-rules)
7. [Calibration notes](#7-calibration-notes)
8. [What the engine cannot express](#8-what-the-engine-cannot-express)
9. [Content rules](#9-content-rules)
10. [References](#10-references)
11. [Free-model traits (#50)](#11-free-model-traits-50)
    - [11.6 Flight traits (model 2, #169)](#116-flight-traits-model-2-169)

## 1. Roles and parameters

| Role  | Ids (order fixed)                                                                                                                                               | Behaviour (MODEL.md §3)                                                                  |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| heavy | `heavy.mass`, `.speed`, `.turnRate`, `.biteForce`, `.biteLethality`, `.biteInterval`, `.biteReach`, `.biteArc`, `.biteAccuracy`, `.shakeRate`, `.bodyRadius`    | One large animal: turn-limited, frontal attack cone, shake-off, slowed by latched weight |
| pack  | `pack.mass`, `.sprintSpeed`, `.cruiseSpeed`, `.sprintEndurance`, `.latchEndurance`, `.recoveryTime`, `.latchChance`, `.dps`, `.bleed`, `.morale`, `.moraleLoss` | Many attackers: sprint/cruise, stamina, latch with damage per second, bleeding, morale   |

The v1 ids were `trex.*` and `tiger.*` in the same order; share links with them are upgraded through an alias map (`upgradeV1` in `src/ui/share.ts`).

Each species carries, besides its eleven preset triangles:

- **bounds**: its own hard limits for sanitising and for the per-animal clamp. _T. rex_ and the tiger keep exactly the v1 bounds. The other species use the v1 bounds widened where needed: heavy mass 100–20,000 kg, heavy weapon force 0.1–150 kN, pack mass 5–1,000 kg. The heavy _Homo erectus_ alone widens further to human size: mass from 20 kg, reach (`biteReach`) from 0.3 m and `bodyRadius` from 0.1 m (`HEAVY_HOMININ_BOUNDS`).
- **era**: `extant` or a range in millions of years; the matchup badge reads it.
- **weapon** (heavies): what `biteForce` stands for. `bite` (_T. rex_), `tusk` (tusks, trunk and trampling), `horn`, `pawBite`, `hands` (bare-hand strikes and grip, _H. erectus_). Only the labels change; the formula is the same.
- **flags**: `adSafe` (whether ads may load on a matchup with this species; read through `matchupAdSafe`, and in the free model through `freeMatchupAdSafe` (§11.1), [ADSENSE.md §6](ADSENSE.md#6-per-matchup-ad-safety)) and `hominin` (adds the thought-experiment note, §9).
- **constants**, not sampled and not in the URL: `hide` and `intimidation` (heavies) and `radius` (packs), §7. `intimidation` multiplies the morale a pack animal loses when the heavy hits it or throws it off, and the minimum recovery time after a hit (not after a throw); it is exactly 1 for every species that shipped before #47 and for the mammoth.

## 2. Catalog

| Species                | Id            | Role  | Era          | Weapon / radius | `hide` | Why                                            | Data quality                               |
| ---------------------- | ------------- | ----- | ------------ | --------------- | -----: | ---------------------------------------------- | ------------------------------------------ |
| _Tyrannosaurus rex_    | `trex`        | heavy | 68–66 Ma     | bite            |      1 | Default, the brand                             | Good for mass, speed, bite                 |
| African bush elephant  | `elephant`    | heavy | extant       | tusk/trample    |    0.3 | Documented lion-pride predation (Savuti)       | Good mass and speed; weapon **S**          |
| African buffalo        | `buffalo`     | heavy | extant       | horn            |    0.5 | Classic lion prey; buffalo also kill lions     | Good mass; speed **U**                     |
| Brown bear             | `brownBear`   | heavy | extant       | bite/paw        |    0.5 | Documented vs wolves and vs Amur tigers        | Good mass and speed; bite **D**            |
| Tiger                  | `tiger`       | pack  | extant       | radius 0.8 m    |      — | Default                                        | As MODEL.md                                |
| Lion                   | `lion`        | pack  | extant       | radius 0.8 m    |      — | The best-documented group hunter of large prey | Good mass, speed, bite                     |
| Gray wolf              | `wolf`        | pack  | extant       | radius 0.5 m    |      — | Best group-size success data [MacNulty 2014]   | Good mass; speed **U**                     |
| Spotted hyena          | `hyena`       | pack  | extant       | radius 0.6 m    |      — | Large clans, measured bite, long chases        | Good                                       |
| Woolly mammoth         | `mammoth`     | heavy | 0.4–0.004 Ma | tusk/trample    |   0.25 | Ice-age megaherbivore with frozen-carcass data | Good mass; speed and weapon **D/S**        |
| _Homo erectus_ (heavy) | `homoErectus` | heavy | 1.9–0.11 Ma  | bare hands      |      1 | Owner request (#47): a hominin on both sides   | Mass **L**; strike force **D**; rest **S** |
| _Homo erectus_ (pack)  | `homoErectus` | pack  | 1.9–0.11 Ma  | radius 0.3 m    |      — | Many hominins vs one heavy                     | Mass **L**; rest **S**                     |
| Polar bear             | `polarBear`   | free  | extant       | bite/paw        |    0.5 | Batch A of the 1.0 renewal (#184), §4.11       | Good mass and speed; strike **S**          |
| Hippopotamus           | `hippo`       | free  | extant       | bite (canines)  |    0.3 | Batch A of the 1.0 renewal (#186), §4.12       | Good mass and gait; speed and bite **S**   |
| _Utahraptor_ (pack)    | `raptor`      | free  | 139–125 Ma   | bite, latch     |      1 | Batch A of the 1.0 renewal (#188), §4.13       | Good mass; bite **D**; speed, buff **S**   |
| White rhinoceros       | `whiteRhino`  | free  | extant       | horn            |    0.3 | Batch A of the 1.0 renewal (#187), §4.14       | Good mass; speed and horn force **S**      |
| _Spinosaurus_          | `spinosaurus` | free  | 100–94 Ma    | bite            |      1 | Batch A of the 1.0 renewal (#185), land duel   | Mass and bite **L**; posture, speed **S**  |
| _Triceratops_          | `triceratops` | free  | 68–66 Ma     | horn            |    0.5 | Batch A′ of the 1.0 renewal (#189), §4.16      | Mass **L**; speed and horn force **S**     |

The polar bear, the hippo, the raptor pack, the white rhino, _Spinosaurus_ and _Triceratops_ exist in free matchups only (§4.11–§4.16, §11.5); the classic role registry and every classic link are unchanged. **Phase 2** (no new mechanics needed, weaker data): Giganotosaurus, Allosaurus, the _Velociraptor_ and _Deinonychus_ variants of the raptor pack, African wild dog. **Deferred** until new mechanics exist (§8): Nile crocodile, Komodo dragon, and _Spinosaurus_ in water (it ships as a land duel, §4.15). Their research tables are in [research/SPECIES.md](research/SPECIES.md) §5.

The UI offers these matchup presets: 10 _T. rex_ vs 100 tigers (default), 1 vs 10 tigers, 5 elephants vs 30 lions, 1 buffalo vs 6 lions, 1 buffalo vs 15 hyenas, 1 brown bear vs 8 wolves, 1 brown bear vs 1 tiger, 1 woolly mammoth vs 12 wolves, 1 _T. rex_ vs 100 _Homo erectus_ (`PRESETS` in `src/ui/form.ts`).

The heavy and the pack _Homo erectus_ share the id `homoErectus` (one id per role registry, like every species) and the same body-mass preset.

## 3. Evidence tags and formulas

### 3.1 Evidence tags and source access

| Tag   | Meaning                                                         |
| ----- | --------------------------------------------------------------- |
| **L** | Literature value, used directly or bracketing a reported range. |
| **D** | Derived from literature with a stated formula (§3.2).           |
| **S** | Speculative: author judgement, deliberately wide.               |
| **U** | Unverified popular figure (no peer-reviewed source found).      |

Source access levels in §10: **[FT]** full text read; **[Abs]** abstract or search summary only; **[WP]** taken from Wikipedia, which cites the primary source; **[MODEL]** already cited in `docs/MODEL.md`. Values marked [Abs] or [WP] should be re-checked against the primary source before they are presented as fact in the UI.

### 3.2 Shared calibration formulas

1. **HP = mass in kg** for both roles (unchanged).
2. **Heavy damage per hit** = weapon force (kN) × lethality (HP/kN) × U(0.7, 1.3) (unchanged). For non-biting weapons (tusks, horns, paws) `biteForce` is only relabelled; the formula stays.
3. **Pack bite force when no measurement exists:** F ≈ 1.35 kN × (BFQ / 139) × (m / 200 kg)^0.57. It is anchored on the tiger (1.2–1.5 kN in MODEL.md, BFQ 139). BFQ values come from the table in [WP: Bite force quotient] (Wroe 2005; Christiansen & Wroe 2007). The 0.57 exponent is the mass exponent of Hite et al.'s BFQ regression, quoted on the same page. Checks: hyena 0.61 kN vs 0.57 kN estimated; wild dog at 18.9 kg 0.35 kN vs 0.43 kN tabulated; lion 1.06–1.21 kN vs 1.59 kN measured in a lioness. Expect about ±30 % error; the formula underestimates lions.
4. **Pack dps from bite force** (F in kN): dps ≈ (2·F_min, 4.4·F_mode, 8·F_max). This reproduces the tiger default 2/6/12 HP/s from 1.2/1.35/1.5 kN. It encodes MODEL.md §5.3: 4–12 HP/kN per bite, one bite or claw strike every 1–2 s, upper tail trimmed.
5. **Heavy turn rate from agility:** ω ≈ ω_T. rex × √(A / A_T. rex), with A the τ/I agility index of [Snively 2019] Table 3 (body + swing leg). Because θ = ½αt², the time to turn a fixed angle scales as 1/√α.
6. **Geometry** (`bodyRadius`, `biteReach`, `packRadius`) is always **S**: half the torso length, plus neck, head, trunk or horns for reach.

## 4. Parameter tables

Ids use the role names (`heavy.*`, `pack.*`). The **Basis** column is the evidence tag the parameter table shows. Hard bounds: §1.

### 4.1 _Tyrannosaurus rex_ (heavy, default)

Unchanged from `docs/MODEL.md` §5.1. Sakamoto 2022's reconstruction (25.4 kN anterior / 48.5 kN posterior) falls inside the current bite-force range, which supports the existing triangle.

| Parameter             | Unit  |   min |  mode |   max | Basis | Source / rationale                                                                                                                        |
| --------------------- | ----- | ----: | ----: | ----: | :---: | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `heavy.mass`          | kg    | 5,650 | 8,000 | 9,500 |   L   | Current default. Erickson 2004; Persons 2019; Hutchinson 2011.                                                                            |
| `heavy.speed`         | m/s   |   3.4 |   5.5 |     8 |   L   | Current default. Hutchinson & Garcia 2002; Sellers 2017; Sellers & Manning 2007 (8.0 m/s for a 6 t model).                                |
| `heavy.turnRate`      | deg/s |    22 |    30 |    45 |   L   | Current default. Hutchinson, Ng-Thow-Hing & Anderson 2007.                                                                                |
| `heavy.biteForce`     | kN    |   8.5 |    35 |    57 |   L   | Current default. Gignac & Erickson 2017; Bates & Falkingham 2012. Sakamoto 2022: 25.4 kN anterior / 48.5 kN posterior (inside the range). |
| `heavy.biteLethality` | HP/kN |     4 |     8 |    12 | **S** | Current default (shared mapping, see MODEL.md §5.3).                                                                                      |
| `heavy.biteInterval`  | s     |   1.5 |   2.5 |     4 | **S** | Current default.                                                                                                                          |
| `heavy.biteReach`     | m     |   4.5 |   5.5 |   6.5 | **S** | Current default (geometry).                                                                                                               |
| `heavy.biteArc`       | deg   |    30 |    45 |    70 | **S** | Current default.                                                                                                                          |
| `heavy.biteAccuracy`  | p     |   0.3 |   0.5 |   0.7 | **S** | Current default.                                                                                                                          |
| `heavy.shakeRate`     | 1/s   |  0.05 |  0.12 |  0.25 | **S** | Current default.                                                                                                                          |
| `heavy.bodyRadius`    | m     |     2 |   2.5 |     3 | **S** | Current default (geometry).                                                                                                               |

### 4.2 African bush elephant (heavy)

- **Evidence.** Bulls average 6.0 t (90 % within 5.2–6.9 t); cows 3.0 t (2.6–3.5 t) [Larramendi 2016, WP]. 6.8 m/s is the fastest reliable elephant speed, recorded in Asian elephants [Hutchinson 2003; 2006]. Mean tusk mass at 60 years: 109 kg in bulls, 17.7 kg in cows [WP].
- **Interactions.** Adults are "considered invulnerable to predation" and mob lions [WP]. At Savuti (Chobe), lions killed 74 elephants in 1993–96, 26 of them older than nine and one bull over 15 [Joubert 2006, via WP]. A 30-lion pride killed about one elephant every three days in the late dry season; 7 of 8 victims were 4–11 years old [Power & Compion 2009].
- **Weapon.** No measured force exists for tusks, trunk blows or trampling. `biteForce` is relabelled "tusk/trample force" and anchored on body weight (3.2 t × g ≈ 31 kN). It is **S**.
- **Engine cannot express:** trampling a downed attacker, trunk grab-and-throw (approximated by `shakeRate`), herd bunching around calves, mock charges that scare attackers without contact, and thick skin (→ `hide`, §7).

| Parameter             | Unit  |   min |  mode |   max | Basis | Source / rationale                                                                                                                  |
| --------------------- | ----- | ----: | ----: | ----: | :---: | ----------------------------------------------------------------------------------------------------------------------------------- |
| `heavy.mass`          | kg    | 2,600 | 3,200 | 6,900 |   L   | Larramendi 2016: adult females 2.6–3.5 t (mean 3.0 t); bulls 5.2–6.9 t (mean 6.0 t). Mode set for a cow-led family herd.            |
| `heavy.speed`         | m/s   |     3 |   4.5 |   6.8 |   L   | Hutchinson 2003/2006: 6.8 m/s fastest reliable elephant speed (Asian elephants); Alexander 1979: 4–4.5 m/s for an African elephant. |
| `heavy.turnRate`      | deg/s |    30 |    50 |    90 | **S** | No data.                                                                                                                            |
| `heavy.biteForce`     | kN    |     8 |    20 |    45 | **S** | Re-labelled "weapon force" (tusks, trunk blows, trampling). Anchored on body weight: 3.2 t × g ≈ 31 kN. No measurement.             |
| `heavy.biteLethality` | HP/kN |     2 |     5 |     9 | **S** | Blunt trauma; lower than a toothed bite per kN.                                                                                     |
| `heavy.biteInterval`  | s     |     2 |     4 |     8 | **S** | —                                                                                                                                   |
| `heavy.biteReach`     | m     |   2.8 |   3.5 |   4.3 | **S** | Geometry: body radius + ~2 m trunk/tusks.                                                                                           |
| `heavy.biteArc`       | deg   |    40 |    60 |    90 | **S** | Trunk sweeps and head swings.                                                                                                       |
| `heavy.biteAccuracy`  | p     |  0.15 |   0.3 |   0.5 | **S** | —                                                                                                                                   |
| `heavy.shakeRate`     | 1/s   |  0.08 |   0.2 |   0.4 | **S** | The trunk can pluck attackers off the body.                                                                                         |
| `heavy.bodyRadius`    | m     |   1.4 |   1.7 |     2 | **S** | Geometry: shoulder height 2.6–3.2 m.                                                                                                |

**Juvenile variant** (calibration only, for the Savuti age class): `heavy.mass` = 400 / 900 / 1,800 kg **S**; all other rows as above.

### 4.3 African (Cape) buffalo (heavy)

- **Evidence.** Males 650–900 kg, females up to 500 kg, skin thicker than 2–3 cm [WP]. No peer-reviewed top speed was found; the common 56 km/h figure is **U**.
- **Interactions.** Lions are the main predator. A pride isolates one animal, attacks the rear and suffocates it with a bite to the nose; in other cases the buffalo drives off or kills lions, and large herds protect against lions in open areas [WP]. Male lions mainly capture buffalo [Funston 2001].
- **Bison proxy.** Wolves hunting bison are the best quantitative group-size data set [MacNulty 2014]. American bison is not in this roster, so a buffalo preset (similar mass) serves as a stand-in for calibration (§7).
- **Engine cannot express:** herd mobbing to rescue a herd member, horn tosses with high throw damage, stampede, and fleeing.

| Parameter             | Unit  |  min | mode |  max | Basis | Source / rationale                                                             |
| --------------------- | ----- | ---: | ---: | ---: | :---: | ------------------------------------------------------------------------------ |
| `heavy.mass`          | kg    |  420 |  600 |  900 |   L   | Males 650–900 kg, females up to 500 kg (via Wikipedia).                        |
| `heavy.speed`         | m/s   |    8 |   11 | 15.5 | **U** | Popular figure ~56 km/h (15.5 m/s). No peer-reviewed measurement found.        |
| `heavy.turnRate`      | deg/s |   60 |   90 |  150 | **S** | No data.                                                                       |
| `heavy.biteForce`     | kN    |    2 |    5 |   10 | **S** | Re-labelled "horn hook force". Body weight at 600 kg ≈ 5.9 kN. No measurement. |
| `heavy.biteLethality` | HP/kN |    4 |    8 |   12 | **S** | Shared mapping.                                                                |
| `heavy.biteInterval`  | s     |    1 |    2 |    4 | **S** | —                                                                              |
| `heavy.biteReach`     | m     |  1.5 |  1.8 |  2.2 | **S** | Geometry: radius + horns.                                                      |
| `heavy.biteArc`       | deg   |   30 |   45 |   70 | **S** | —                                                                              |
| `heavy.biteAccuracy`  | p     |  0.2 | 0.35 | 0.55 | **S** | —                                                                              |
| `heavy.shakeRate`     | 1/s   | 0.03 | 0.08 |  0.2 | **S** | Lions on the rump are hard to dislodge.                                        |
| `heavy.bodyRadius`    | m     |  0.7 | 0.85 |    1 | **S** | Geometry: head–body length 2.1–3.0 m.                                          |

### 4.4 Brown bear (heavy)

- **Evidence.** Mean adult male 217 kg across 19 populations, female 152 kg; coastal bears are about twice as heavy [WP]. 48 km/h is the highest reliably recorded speed in Yellowstone [WP: Grizzly bear, citing Kearns 1937]. Claws 5–6 cm [WP]. Bears fight by striking with the paws and biting the head or neck [WP].
- **Interactions.** Brown bears regularly take wolf kills, and most carcass conflicts end without bloodshed [WP]. The first recorded grizzly kill of an adult wolf in the western US was published in 2008 [Jimenez 2008]. In the Russian Far East, Amur tigers attacked brown and black bears in 32 recorded cases (1944–59); bears killed female tigers or cubs in 4 [WP].
- **Engine cannot express:** 360° paw strikes at close range (the frontal cone is too narrow for a bear surrounded by wolves), sitting back against cover, and a fat/fur layer that reduces wolf damage (→ `hide`, §7).

| Parameter             | Unit  | min | mode |  max | Basis | Source / rationale                                                                                             |
| --------------------- | ----- | --: | ---: | ---: | :---: | -------------------------------------------------------------------------------------------------------------- |
| `heavy.mass`          | kg    | 130 |  220 |  450 |   L   | Mean adult male 217 kg over 19 populations, female 152 kg; coastal bears about twice as heavy (via Wikipedia). |
| `heavy.speed`         | m/s   |   8 |   11 | 13.3 |   L   | 48 km/h (13.3 m/s) the highest reliably recorded in Yellowstone (Kearns 1937, via Wikipedia).                  |
| `heavy.turnRate`      | deg/s |  60 |  120 |  200 | **S** | Agile quadruped; no data.                                                                                      |
| `heavy.biteForce`     | kN    | 0.6 |  1.2 |    3 |   D   | Bite ≈ 0.8–1.1 kN derived from BFQ 78 (formula in §3.2). Max widened for paw strikes (unmeasured).             |
| `heavy.biteLethality` | HP/kN |   4 |    8 |   12 | **S** | Shared mapping.                                                                                                |
| `heavy.biteInterval`  | s     | 0.8 |  1.5 |    3 | **S** | Alternating swipes and bites.                                                                                  |
| `heavy.biteReach`     | m     | 1.2 |  1.5 |  1.9 | **S** | Geometry: radius + head/forelimb.                                                                              |
| `heavy.biteArc`       | deg   |  45 |   70 |  100 | **S** | Forelimb swipes widen the frontal arc.                                                                         |
| `heavy.biteAccuracy`  | p     | 0.3 | 0.45 | 0.65 | **S** | —                                                                                                              |
| `heavy.shakeRate`     | 1/s   | 0.1 | 0.25 |  0.5 | **S** | Can roll and swat.                                                                                             |
| `heavy.bodyRadius`    | m     | 0.6 | 0.75 |  0.9 | **S** | Geometry.                                                                                                      |

### 4.5 Tiger (pack, default)

Unchanged from MODEL.md §5.2. One additional documented interaction is worth a matchup preset: Amur tigers vs brown bears (§4.4). Tigers are also documented against dhole packs, with the outcome depending on pack size [WP: Tiger]. That would need a heavy tiger preset (open question).

| Parameter              | Unit |  min |  mode |   max | Basis | Source / rationale                                                        |
| ---------------------- | ---- | ---: | ----: | ----: | :---: | ------------------------------------------------------------------------- |
| `pack.mass`            | kg   |  100 |   180 |   260 |   L   | Current default (MODEL.md §5.2).                                          |
| `pack.sprintSpeed`     | m/s  |   11 |    14 |    18 | **S** | Current default.                                                          |
| `pack.cruiseSpeed`     | m/s  |    4 |     6 |     8 | **S** | Current default.                                                          |
| `pack.sprintEndurance` | s    |   10 |    20 |    40 | **S** | Current default.                                                          |
| `pack.latchEndurance`  | s    |   15 |    30 |    60 | **S** | Current default.                                                          |
| `pack.recoveryTime`    | s    |   30 |    60 |   120 | **S** | Current default.                                                          |
| `pack.latchChance`     | p    | 0.15 |  0.35 |   0.6 | **S** | Current default.                                                          |
| `pack.dps`             | HP/s |    2 |     6 |    12 |   D   | Current default: bite 1.2–1.5 kN × 4–12 HP/kN per 1–2 s.                  |
| `pack.bleed`           | 1/s  |    0 | 0.002 | 0.005 | **S** | Current default.                                                          |
| `pack.morale`          | 0–1  |  0.4 |   0.6 |  0.85 | **S** | Current default.                                                          |
| `pack.moraleLoss`      | 0–1  | 0.03 |  0.08 |  0.15 | **S** | Current default.                                                          |
| _constant_ `radius`    | m    |      |   0.8 |       | **S** | Body contact radius (the former engine constant `tigerRadius` was 0.8 m). |

### 4.6 Lion (pack)

- **Evidence.** Females 110–144 kg, males 160–225 kg (Southern Africa) [WP, Smuts 1980]. Top speed 74.1 km/h recorded [WP, Wilson 2018]; lions normally run only in short bursts at 48–59 km/h [WP]. A lioness bite measured 1,594 N at the canines [WP, van der Meijden 2023]; the Wroe 2005 estimate of 1,768 N is quoted by secondary sources **[U]**.
- **Cooperation.** Prides average about 15, and up to 30 have been observed [WP]. In coordinated hunts, "wing" lionesses circle and start the attack while "centres" wait for prey fleeing toward them, and each lioness repeats her position [Stander 1992]. A companion Etosha study by the same author ("Foraging dynamics of lions in a semi-arid environment", 1992) reports capture success rising with group size (abstract via search; citation details **[U]**).
- **Engine cannot express:** position-specific latch effects (a nose hold on a buffalo is lethal, a rump hold is not), and role assignment (wing vs centre), which `flank` only approximates.

| Parameter              | Unit |  min |  mode |   max | Basis | Source / rationale                                                                                                  |
| ---------------------- | ---- | ---: | ----: | ----: | :---: | ------------------------------------------------------------------------------------------------------------------- |
| `pack.mass`            | kg   |  110 |   150 |   225 |   L   | Females 110–144 kg, males 160–225 kg (Smuts 1980, via Wikipedia). Mode for a mixed hunting pride.                   |
| `pack.sprintSpeed`     | m/s  |   11 |    14 |  20.6 |   L   | Short bursts at 48–59 km/h; 74.1 km/h (20.6 m/s) recorded by Wilson 2018 (via Wikipedia).                           |
| `pack.cruiseSpeed`     | m/s  |    3 |     5 |     7 | **S** | —                                                                                                                   |
| `pack.sprintEndurance` | s    |    8 |    15 |    30 | **S** | Lions run fast only in short bursts; heart ~0.45–0.57 % of body mass (via Wikipedia).                               |
| `pack.latchEndurance`  | s    |   20 |    45 |   120 | **S** | Can hold an ungulate throat up to 13 min (via Wikipedia), but riding a large, moving animal is shorter.             |
| `pack.recoveryTime`    | s    |   40 |    90 |   180 | **S** | —                                                                                                                   |
| `pack.latchChance`     | p    |  0.2 |   0.4 |  0.65 | **S** | Coordinated pride roles ("wings" and "centres", Stander 1992). Success rises with group size (Stander 1992 Etosha). |
| `pack.dps`             | HP/s |  2.5 |     7 |    14 |   D   | Bite 1.2–1.8 kN: lioness measured 1,594 N (van der Meijden 2023); Wroe 2005 estimate 1,768 N. Formula in §3.3.      |
| `pack.bleed`           | 1/s  |    0 | 0.002 | 0.005 | **S** | As tiger.                                                                                                           |
| `pack.morale`          | 0–1  | 0.45 |  0.65 |   0.9 | **S** | Social hunters; prides persist against elephants (Power & Compion 2009) but adults are usually avoided.             |
| `pack.moraleLoss`      | 0–1  | 0.02 |  0.06 |  0.12 | **S** | —                                                                                                                   |
| _constant_ `radius`    | m    |      |   0.8 |       | **S** | Body contact radius (the former engine constant `tigerRadius` was 0.8 m).                                           |

### 4.7 Gray wolf (pack)

- **Evidence.** Mean body mass 40 kg, range 12–79 kg [WP]. No peer-reviewed sprint speed was found; 56–65 km/h is **U**. Packs average 8 in North America and 5.5 in Europe, with up to 42 recorded [WP].
- **Cooperation.** Against bison, capture success rises with group size and levels off at 9–13 wolves; solo capture success is 0.01 on bison vs 0.14 on elk [MacNulty 2014]. The paper's ethogram (approach → attack-group → attack-individual → capture, "biting and restraining") maps closely onto the engine's Approach → Latched states [MacNulty 2014, Table 1].
- **Engine cannot express:** coursing a fleeing heavy (heavies never flee), and ganging up on one target in the "attack-individual" phase. `flank` spreads attackers instead.

| Parameter              | Unit |   min |  mode |   max | Basis | Source / rationale                                                                                                               |
| ---------------------- | ---- | ----: | ----: | ----: | :---: | -------------------------------------------------------------------------------------------------------------------------------- |
| `pack.mass`            | kg   |    30 |    42 |    60 |   L   | Mean 40 kg; > 54 kg uncommon; record 79 kg (via Wikipedia).                                                                      |
| `pack.sprintSpeed`     | m/s  |    12 |    15 |    18 | **U** | Popular 56–65 km/h; no peer-reviewed measurement found.                                                                          |
| `pack.cruiseSpeed`     | m/s  |   2.5 |     4 |     6 | **U** | Trot ~10 km/h (popular); lope faster.                                                                                            |
| `pack.sprintEndurance` | s    |    20 |    40 |    90 | **S** | Moose chases in a Scandinavian snow-tracking study were short (SLU, 1997–2003; units unverified); wolves are endurance trotters. |
| `pack.latchEndurance`  | s    |    10 |    25 |    60 | **S** | Wolves bite and hang on hindquarters or nose ("capture: biting and restraining", MacNulty 2014).                                 |
| `pack.recoveryTime`    | s    |    30 |    60 |   120 | **S** | —                                                                                                                                |
| `pack.latchChance`     | p    |   0.1 |  0.25 |  0.45 | **S** | Calibration only: solo capture success 0.01 on bison vs 0.14 on elk (MacNulty 2014).                                             |
| `pack.dps`             | HP/s |   0.8 |   2.5 |     6 |   D   | Bite ≈ 0.4–0.75 kN derived from BFQ 136 (formula in §3.2).                                                                       |
| `pack.bleed`           | 1/s  | 0.001 | 0.003 | 0.006 | **S** | Wolves may wound large prey and rest before killing it (via Wikipedia).                                                          |
| `pack.morale`          | 0–1  |  0.35 |  0.55 |   0.8 | **S** | Bear–wolf carcass conflicts mostly end without bloodshed (via Wikipedia).                                                        |
| `pack.moraleLoss`      | 0–1  |  0.03 |  0.08 |  0.15 | **S** | —                                                                                                                                |
| _constant_ `radius`    | m    |       |   0.5 |       | **S** | Body contact radius (the former engine constant `tigerRadius` was 0.8 m).                                                        |

### 4.8 Spotted hyena (pack)

- **Evidence.** 40–64 kg in the Serengeti, ~68 kg in Zambia [WP]. Chases of several kilometres at up to 60 km/h; heart ~1 % of body mass [WP]. Estimated 566 N canine and 986 N carnassial bite for a 63 kg animal [WP, Christiansen & Wroe 2007]. 4,500 N is the highest bite force recorded in a carnivoran [Erickson 2012], from a captive-hyena study (Binder & Van Valkenburgh 2000, via WP).
- **Cooperation.** Clans of up to 80. Hyenas hunt alone, in parties of 2–5 or in large groups [WP]. They usually prevail against lionesses without males when they outnumber them 4 : 1 [WP].
- **Engine cannot express:** morale that depends on the local numbers ratio (§8, M11).

| Parameter              | Unit |   min |  mode |   max | Basis | Source / rationale                                                                                                                                                               |
| ---------------------- | ---- | ----: | ----: | ----: | :---: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pack.mass`            | kg   |    40 |    55 |    70 |   L   | Serengeti males 40.5–55 kg, females 44.5–63.9 kg; Zambia ~68 kg (via Wikipedia).                                                                                                 |
| `pack.sprintSpeed`     | m/s  |    11 |    14 |  16.7 |   L   | Chases at up to 60 km/h (Kruuk 1972, via Wikipedia).                                                                                                                             |
| `pack.cruiseSpeed`     | m/s  |     3 |   4.5 |     6 | **S** | —                                                                                                                                                                                |
| `pack.sprintEndurance` | s    |    30 |    60 |   150 | **S** | Chases of several km; heart ~1 % of body mass (via Wikipedia).                                                                                                                   |
| `pack.latchEndurance`  | s    |    15 |    30 |    60 | **S** | —                                                                                                                                                                                |
| `pack.recoveryTime`    | s    |    30 |    60 |   120 | **S** | —                                                                                                                                                                                |
| `pack.latchChance`     | p    |  0.15 |   0.3 |   0.5 | **S** | Calibration only: wildebeest calves 15 % solo vs 74 % in groups (Kruuk 1972, secondary); ~1/3 of attempts succeed in Masai Mara (Holekamp 1997, secondary).                      |
| `pack.dps`             | HP/s |   1.2 |     4 |    12 |   D   | Estimated 566 N canine / 986 N carnassial for 63 kg (Christiansen & Wroe 2007, via Wikipedia); 4,500 N measured maximum (Binder & Van Valkenburgh 2000, cited by Erickson 2012). |
| `pack.bleed`           | 1/s  | 0.001 | 0.003 | 0.008 | **S** | Feeds on live prey.                                                                                                                                                              |
| `pack.morale`          | 0–1  |  0.35 |  0.55 |   0.8 | **S** | Prevails against lionesses at ≥ 4:1 (via Wikipedia): numbers-dependent courage the engine cannot express.                                                                        |
| `pack.moraleLoss`      | 0–1  |  0.03 |  0.08 |  0.15 | **S** | —                                                                                                                                                                                |
| _constant_ `radius`    | m    |       |   0.6 |       | **S** | Body contact radius (the former engine constant `tigerRadius` was 0.8 m).                                                                                                        |

### 4.9 Woolly mammoth (heavy)

- **Evidence.** Roughly the size of the African bush elephant. Average males 2.8–3.15 m at the shoulder and 4.5–6 t, females 2.3–2.6 m and 2.8–4 t [Larramendi 2017, via WP: Woolly mammoth]; the largest males about 3.5 m and 8.2 t [Larramendi 2016, via WP]. Skin no thicker than an elephant's (about 1.25–2.5 cm), a fat layer up to 10 cm, guard hairs 30 cm on the back and up to 90 cm on the flanks [WP]. The species arose from _M. trogontherii_ in Siberia about 400 ka; mainland populations lasted to about 10 ka, Wrangel Island to about 4 ka [WP].
- **Weapon.** Long, strongly curved tusks, "unsuitable for stabbing but may have been used for hitting", as injuries to fossil shoulder blades suggest [WP]. As for the elephant, `biteForce` is relabelled "tusk/trample force" and anchored on body weight (4.5 t × g ≈ 44 kN); it is **S**.
- **Interactions.** "Adult woolly mammoths could effectively defend themselves from predators with their tusks, trunks, and size; however, juveniles and weakened adults were vulnerable to pack hunters such as wolves, cave hyenas, and large felines" [WP]. No record of a pack taking an adult exists, so pairings with wolves and hyenas are "no recorded encounters" (§5), not documented.
- **Engine cannot express:** the same gaps as the elephant (trampling, trunk throws, herd defence of calves), plus snow and cold.

| Parameter             | Unit  |   min |  mode |   max | Basis | Source / rationale                                                                                                       |
| --------------------- | ----- | ----: | ----: | ----: | :---: | ------------------------------------------------------------------------------------------------------------------------ |
| `heavy.mass`          | kg    | 2,800 | 4,500 | 6,000 |   L   | Females 2.8–4 t, average males 4.5–6 t (Larramendi et al. 2017, via Wikipedia). Mode for a mixed adult.                  |
| `heavy.speed`         | m/s   |     3 |   4.5 |   6.8 |   D   | No measurement. Elephant analogue (same mass class and limb design): the elephant row, Hutchinson 2003/2006.             |
| `heavy.turnRate`      | deg/s |    30 |    50 |    90 | **S** | As the elephant.                                                                                                         |
| `heavy.biteForce`     | kN    |    10 |    25 |    50 | **S** | Re-labelled "tusk/trample force". Body weight at 4.5 t ≈ 44 kN. No measurement.                                          |
| `heavy.biteLethality` | HP/kN |     2 |     5 |     9 | **S** | Blunt trauma, as the elephant.                                                                                           |
| `heavy.biteInterval`  | s     |     2 |     4 |     8 | **S** | —                                                                                                                        |
| `heavy.biteReach`     | m     |   2.8 |   3.5 |   4.5 | **S** | Geometry: body radius + curved tusks and trunk.                                                                          |
| `heavy.biteArc`       | deg   |    40 |    60 |    90 | **S** | Tusk sweeps and head swings.                                                                                             |
| `heavy.biteAccuracy`  | p     |  0.15 |   0.3 |   0.5 | **S** | —                                                                                                                        |
| `heavy.shakeRate`     | 1/s   |  0.08 |   0.2 |   0.4 | **S** | Trunk, as the elephant.                                                                                                  |
| `heavy.bodyRadius`    | m     |   1.3 |   1.6 |   1.9 | **S** | Geometry: shoulder height 2.3–3.15 m, a little lower than the elephant.                                                  |
| _constant_ `hide`     | ×     |       |  0.25 |       | **S** | Elephant skin plus a fat layer up to 10 cm and guard hair up to 90 cm: a little more protection than the elephant's 0.3. |

### 4.10 _Homo erectus_ (heavy and pack)

**Framing.** _Homo erectus_ is an extinct human species of about 1.9 Ma to 117–108 ka (last appearance at Ngandong, Java) [Rizal 2020]. It is modelled on exactly the same footing as every animal: **unclothed, no tools, no weapons, no fire, no trained fighting skill**, only the physical capability of an average healthy adult. This is a thought experiment on physical capability; it does not depict or endorse real violence, and the badge, the model page and the parameter pages say so. Living humans are not modelled (§9).

- **Evidence.** Reconstructed adult height 141–167 cm, and "about 50 kg may have been normal" [WP: Homo erectus]. The Nariokotome boy (KNM-WT 15000) weighed 51–54 kg at death; adult projections are 160–178 cm and 60–83 kg [Cunningham 2018, via WP: Turkana Boy]. Dmanisi individuals are at the small end [Garvin 2017, Abs]. Grabowski et al. found that earlier estimates were inflated by large modern reference samples, while confirming that _H. erectus_ was larger than earlier hominins [Grabowski 2015, Abs]. Endurance-running traits appear with early _Homo_ about 2 Ma [Bramble & Lieberman 2004, Abs]; some _H. erectus_ torsos may suit power running more than modern humans [WP, citing Bastir 2020].
- **Modern-human analogues.** No performance can be measured on a fossil, so running, striking and stamina borrow modern-human figures. Maximal straight punches of novice boxers: 1.6 kN lead hand, 2.4 kN rear hand; intermediate 2.3/3.7 kN, elite 2.8/4.8 kN [Smith 2000, Abs]. Untrained adults strike below novice boxers. Molar bite force of young adults: 597–909 N by sex and study [Abs: PubMed 8322012 (1993); Acta Odontol. Scand. (1995)]; the bite is not the weapon here.
- **Mapping bare hands onto the heavy weapon (D/S).** A heavy hit deals `biteForce × biteLethality × U(0.7, 1.3)` HP. With strike force 0.8–2.4 kN (**D**: novice-boxer peaks as the ceiling, untrained adults below) and a blunt, toothless lethality of 0.2–1 HP/kN (**S**, below the elephant's blunt 2–9), a hit costs a 42 kg wolf about 0.75 HP of 42 at the mode. The engine sends every hit attacker into `Recover` and takes a fixed 0.25 of its morale (0.1 for a throw, MODEL.md §3.8), independent of damage. Calibrated for bites, tusks and horns, this let a bare-handed hominin rout a lone tiger in 98 % of runs. `intimidation` = 0.02 (**S**) scales those morale losses and the 5 s minimum recovery after a hit (not after a throw) for _H. erectus_ only: a blow that costs a predator a few HP is not a deterrent like a bite (§7).
- **Mapping bare hands onto pack damage (S).** `pack.dps` 0.2–2 HP/s: about one strike or grip action per second × 0.8–2.4 kN × 0.3–1 HP/kN, trimmed. The tiger's formula (§3.2 item 4) is for bites and does not apply.
- **Engine cannot express:** throwing, climbing, cooperative planning, and anything that needs tools or fire (all excluded by the framing anyway); heat dissipation by sweating, which is what makes humans endurance runners, appears only as fast recovery.
- **Free model 5 (#167).** The free engine already scales hit morale by damage (FREE-MATCHUPS.md §4.3), so from free model 5 the free _H. erectus_ has `intimidation` 1; the classic heavy keeps 0.02 (the classic engine has no damage scaling). The owner chose option B on 2026-11-20, with the instruction to re-source the `morale` and `strikeLethality` rows rather than widen them. The prototype on #167 used morale 0.5 / 0.7 / 0.9 and lethality 0.3 / 0.8 / 1.5. What the sources support:
  - **Morale, re-sourced and raised (S).** The old rationale ("no predator-like attack drive towards a large animal") is about attacking, not about standing one's ground. The closest observable case of an unarmed hominoid of about hominin size facing a carnivore is the Taï chimpanzees: over five years, 29 leopard–chimpanzee interactions in which the chimpanzees chased the leopard away 9 times and came to the rescue of calling group members 11 times; adults that were attacked fought back and survived with 5 to 19 wounds, and one mother faced the leopard to save her son [Boesch 1991, FT]. Among people, an aggressive response lowered the odds of a cougar attack, being alone raised them, and intervention by others cut a child's odds of death 4.6-fold [Mattson 2011, Abs]. Both say an unarmed ape stands and fights a carnivore of its own size rather than breaking at the first wound, which is what a carnivore's own `morale` row encodes. No study gives a number, so the row is **S**: 0.45 / 0.65 / 0.85, the lion's mode, between the carnivores (0.55–0.65) and the herd herbivores (0.75–0.8), and below the prototype's 0.7 / 0.9. Group and solo morale: the same sources support the existing pack-buff `moraleSupport` (0.04) and rout contagion of §11.4, which stay as they are.
  - **Strike lethality, re-sourced and kept (S).** The force of a bare-hand blow is already the `strikeForce` row (novice to Olympic punches 1.6–3.4 kN [Smith 2000; Walilko 2005, Abs]); fist and open-palm strikes reach the same peak force [Morgan & Carrier 2013, Abs]. No source measures the injury such a blow does to a carnivore's body, and in the Taï observations chimpanzees that tried to harm a leopard picked up clubs; no leopard is reported hurt by bare hands [Boesch 1991]. Nothing supports a blunt, toothless blow doing more harm per kN than the 0.2–1 HP/kN already set below the elephant's 2–9, so the row stays 0.2 / 0.5 / 1 (**S**) and the prototype's 0.3 / 0.8 / 1.5 is not taken.
  - **Result** (free model 5, 500 runs, [research/CALIBRATION.md §22](research/CALIBRATION.md#22-hominin-hit-morale-herd-defence-and-free-model-5-167-72)): a lone hominin wins 8.8 % against one wolf and 3.2 % against one hyena (model 4: 0 %), and still 0 % against a tiger or a lion, in both flight modes. The §7 target "loses most runs" holds; the prototype B's 21 % against a wolf came mostly from the lethality rows the sources do not support.

| Parameter                 | Unit  |  min | mode |  max | Basis | Source / rationale                                                                                                                                                                                                                                               |
| ------------------------- | ----- | ---: | ---: | ---: | :---: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `heavy.mass`              | kg    |   40 |   52 |   68 |   L   | About 50 kg typical; KNM-WT 15000 51–54 kg at death, adult 60–83 kg projected; Dmanisi smaller (via Wikipedia).                                                                                                                                                  |
| `heavy.speed`             | m/s   |    5 |  6.5 |  8.5 | **S** | Modern-human analogue for an untrained adult running speed held over a fight; elite sprinters peak near 10–12 m/s.                                                                                                                                               |
| `heavy.turnRate`          | deg/s |  120 |  200 |  300 | **S** | A biped pivots in well under a second.                                                                                                                                                                                                                           |
| `heavy.biteForce`         | kN    |  0.8 |  1.5 |  2.4 |   D   | Re-labelled "bare-hand strike and grip force". Novice boxers 1.6 kN lead / 2.4 kN rear hand (Smith 2000) as ceiling.                                                                                                                                             |
| `heavy.biteLethality`     | HP/kN |  0.2 |  0.5 |    1 | **S** | Blunt, untrained strikes without claws or teeth: about 0.75 HP per hit on a 42 kg wolf at the mode.                                                                                                                                                              |
| `heavy.biteInterval`      | s     |  0.6 |    1 |    2 | **S** | Roughly one committed strike per second.                                                                                                                                                                                                                         |
| `heavy.biteReach`         | m     |  0.7 | 0.85 |    1 | **S** | Geometry: arm length from a 141–167 cm body.                                                                                                                                                                                                                     |
| `heavy.biteArc`           | deg   |   50 |   70 |  100 | **S** | Two arms cover a wide frontal arc.                                                                                                                                                                                                                               |
| `heavy.biteAccuracy`      | p     | 0.15 | 0.25 |  0.4 | **S** | Untrained strikes at a moving, low-built animal.                                                                                                                                                                                                                 |
| `heavy.shakeRate`         | 1/s   | 0.03 | 0.08 | 0.15 | **S** | Prying off a latched carnivore by hand is slow; well below the bears and the elephant.                                                                                                                                                                           |
| `heavy.bodyRadius`        | m     |  0.2 | 0.25 |  0.3 | **S** | Geometry: half the shoulder width.                                                                                                                                                                                                                               |
| _constant_ `hide`         | ×     |      |    1 |      | **S** | Bare skin, no fur or thick hide: no reduction (the identity, like _T. rex_).                                                                                                                                                                                     |
| _constant_ `intimidation` | ×     |      | 0.02 |      | **S** | Morale and recovery effect of a bare-hand hit relative to a bite or tusk blow (1 for every other heavy). Chosen so a lone hominin loses most fights against one tiger, lion or hyena (§7). Classic engine only: the free engine uses 1 from free model 5 (#167). |

| Parameter              | Unit |  min |   mode |   max | Basis | Source / rationale                                                                                            |
| ---------------------- | ---- | ---: | -----: | ----: | :---: | ------------------------------------------------------------------------------------------------------------- |
| `pack.mass`            | kg   |   40 |     52 |    68 |   L   | As the heavy row.                                                                                             |
| `pack.sprintSpeed`     | m/s  |    6 |    7.5 |     9 | **S** | Modern-human analogue: untrained adults far below the ~10 m/s of the fastest sprinters (Bramble & Lieberman). |
| `pack.cruiseSpeed`     | m/s  |  2.3 |      3 |     4 | **S** | Comfortable distance-running speeds; humans are endurance runners (Bramble & Lieberman 2004).                 |
| `pack.sprintEndurance` | s    |   20 |     40 |    90 | **S** | Near-maximal running fades within about a minute.                                                             |
| `pack.latchEndurance`  | s    |   15 |     30 |    60 | **S** | Holding on to a moving animal by grip alone.                                                                  |
| `pack.recoveryTime`    | s    |   20 |     40 |    90 | **S** | Faster than the carnivores (30–180 s): sweating and endurance physiology. The model's only "endurance" lever. |
| `pack.latchChance`     | p    |  0.1 |    0.2 |  0.35 | **S** | No claws or bite hold; lower than every carnivore.                                                            |
| `pack.dps`             | HP/s |  0.2 |    0.8 |     2 | **S** | Bare-hand mapping above.                                                                                      |
| `pack.bleed`           | 1/s  |    0 | 0.0005 | 0.002 | **S** | Blunt strikes rarely open wounds.                                                                             |
| `pack.morale`          | 0–1  |  0.3 |    0.5 |  0.75 | **S** | No predator-like attack drive towards a large animal. Free model 5: 0.45 / 0.65 / 0.85 (**S**, above).        |
| `pack.moraleLoss`      | 0–1  | 0.04 |    0.1 |  0.18 | **S** | —                                                                                                             |
| _constant_ `radius`    | m    |      |    0.3 |       | **S** | Body contact radius: half the shoulder width plus clearance.                                                  |

### 4.11 Polar bear (free model only, #184)

The first species without a legacy entry: the classic engine does not offer it, and its free entry is built from its own source sheet with `defineFreeSpecies` (§11.5). The full sheet, with the free trait names, the sensitivity range of every **S** value and its measured swing, is in [research/SPECIES.md §5.5](research/SPECIES.md#55-polar-bear-heavy-phase-2-shipped-in-the-free-model-184); the calibration is in [research/CALIBRATION.md §13](research/CALIBRATION.md#13-polar-bear-184).

- **Evidence.** Adult males 300–800 kg, females 150–300 kg; up to about 40 km/h (an estimate); usual travel 5.5 km/h [WP: Polar bear]. It hunts young walruses; adults are too formidable [WP: Polar bear]. No bite force is published in the table used for the BFQ formula (§3.2), so strike force is **S**.
- **Model.** Mechanically like the brown bear: solitary (no pack buff), strikes in a frontal cone and does not latch. Under model 1 every behaviour row and both constants (`hide` 0.5, `intimidation` 1) are the brown bear's; only mass, speed, strike force, reach and body radius differ.
- **Model 2 (#169).** Researched polar bear values replace three of the brown bear's behaviour rows: `sprintEndurance` 10 / 25 / 60 s and `recoveryTime` 60 / 120 / 300 s (running is costly and heats it [Hurst 1982a, b]), `morale` 0.4 / 0.6 / 0.8 (it yields to grizzlies [Miller 2015]), all **S**; and it gets flight traits (§11.6). The other rows and both constants were reviewed and kept ([research/SPECIES.md §14.5](research/SPECIES.md#145-polar-bear-behaviour-rows-model-2)). The table below is model 1.
- **Glyph.** Body radius is the brown bear's scaled by (mass ratio)^(1/3) (**D**), and the replay sizes the glyph from it: a dot of 0.95 m at the mode, larger than the brown bear's 0.75 m. Runs whose sampled radius reaches 1 m draw triangles, as the buffalo's top value does.
- **Content check.** `adSafe`: yes. Era: extant. Overlap: with every living species "no recorded encounter"; with the brown bear the ranges meet in the Arctic and wild hybrids are recorded [WP: Polar bear], which is the preset's "Why?", not a recorded fight; with _T. rex_ "never met"; with the woolly mammoth and _H. erectus_ "no recorded overlap". No what-if tag. Korean counter 마리; text-share symbol 🐻‍❄️.
- **Preset.** `polar-bear-brown-bear`, 1 v 1 (design §6 #17), ready in Simple mode through the one-on-one rout override ([PRESETS.md](PRESETS.md#overrides-and-holds)).

| Free trait        | Unit  |   min |  mode |   max | Basis | Source / rationale                                                  |
| ----------------- | ----- | ----: | ----: | ----: | :---: | ------------------------------------------------------------------- |
| `mass`            | kg    |   250 |   450 |   800 |   L   | Adult males 300–800 kg, females 150–300 kg (via Wikipedia).         |
| `bodyRadius`      | m     |  0.75 |  0.95 |   1.1 |   D   | Brown bear 0.6 / 0.75 / 0.9 m × (mass ratio)^(1/3).                 |
| `turnRate`        | deg/s |    50 |   100 |   180 | **S** | Heavier than the brown bear (60–200).                               |
| `sprintSpeed`     | m/s   |     6 |     9 |  11.1 |   L   | Up to about 40 km/h (estimate, via Wikipedia).                      |
| `cruiseSpeed`     | m/s   |     1 |   1.5 |     2 |   L   | Usual travel 5.5 km/h (via Wikipedia); ends ±0.5 m/s.               |
| `sprintEndurance` | s     |    20 |    45 |   120 | **S** | Brown bear.                                                         |
| `recoveryTime`    | s     |    45 |    90 |   180 | **S** | Brown bear.                                                         |
| `strikeForce`     | kN    |   0.8 |   1.5 |   3.5 | **S** | Brown bear scaled by mass^0.57; no BFQ published in the table used. |
| `strikeLethality` | HP/kN |     4 |     8 |    12 | **S** | Shared mapping.                                                     |
| `strikeInterval`  | s     |   0.8 |   1.5 |     3 | **S** | Brown bear: alternating swipes and bites.                           |
| `strikeReach`     | m     |   1.3 |   1.6 |     2 | **S** | Geometry: radius + head and forelimb.                               |
| `strikeArc`       | deg   |    45 |    70 |   100 | **S** | Brown bear: forelimb swipes widen the frontal arc.                  |
| `strikeAccuracy`  | p     |   0.3 |  0.45 |  0.65 | **S** | Brown bear.                                                         |
| `shakeRate`       | 1/s   |   0.1 |  0.25 |   0.5 | **S** | Brown bear.                                                         |
| `bleed`           | 1/s   | 0.001 | 0.003 | 0.006 | **S** | Brown bear (claws).                                                 |
| `morale`          | 0–1   |  0.55 |  0.75 |   0.9 | **S** | Brown bear.                                                         |
| `moraleLoss`      | 0–1   |  0.02 |  0.05 |   0.1 | **S** | Shared heavy placeholder (read only by social species).             |
| latch traits      |       |       |       |       |   –   | Inactive (neutral, §11.1): the polar bear does not latch.           |

### 4.12 Hippopotamus (free model only, #186)

Built from its own source sheet with `defineFreeSpecies` (§11.5), like the polar bear; the classic engine does not offer it. The full sheet, with the free trait names, the sensitivity range of every **S** value, its measured swing and the sources, is in [research/SPECIES.md §5.18](research/SPECIES.md#518-hippopotamus-heavy-batch-a-shipped-in-the-free-model-186); the calibration is in [research/CALIBRATION.md §14](research/CALIBRATION.md#14-hippopotamus-186).

- **Evidence.** Mean adult mass 1.48 t for bulls and 1.365 t for cows [WP: Hippopotamus]; wild adults 1,300–3,200 kg [ADW]. Hippos trot at every speed and use brief aerial phases when running fast [Hutchinson & Pringle 2024]. Skin about 6 cm thick; lower canines up to 50 cm, used in combat [WP: Hippopotamus].
- **Unverified values turned into S.** Top speed: about 8 m/s (30 km/h) is claimed but has never been measured [Hutchinson & Pringle 2024], so `sprintSpeed` is 4 / 6 / 8.3 m/s **S** with the claim as the maximum. Bite: the common figure (about 8.1 kN, one female, measured for television) has no published primary record that could be checked, so `strikeForce` is 4 / 8 / 15 kN **S** with that figure as the mode and a bull's body weight as the maximum. A second search (#210) found no primary record, measurement or skull-based estimate either, so the range was kept. Calibration shows the speed barely matters (+1.7 pp over its range) and the bite matters a lot (+29.9 pp).
- **Model.** A heavy, solitary striker: pods exist, but adults form almost no social bonds and graze alone [WP: Hippopotamus], so it gets no pack buff; it bites in a frontal cone and does not latch. `hide` 0.3 (**S**, the elephant's value: thick skin) and `intimidation` 1. Water, its refuge and fighting ground, is not modelled (§8).
- **Glyph.** Body radius is the buffalo's scaled by (mass ratio)^(1/3) (**D**): 1 / 1.15 / 1.55 m. Every value is at least 1 m, so the replay always draws the hippo as a triangle, 3.2 m long at the mode.
- **Content check.** `adSafe`: yes. Era: extant. Overlap: lions and spotted hyenas prey on young hippos, and lion prides occasionally on adults [WP: Hippopotamus], which free mode has no badge for; with every other living species "no recorded encounter"; with _T. rex_ "never met"; with the woolly mammoth and _H. erectus_ "no recorded overlap". No what-if tag. Korean counter 마리; text-share symbol 🦛.
- **Presets.** `elephant-hippo`, 1 v 1 (design §6 #16), ready in Simple mode through the one-on-one rout override ([PRESETS.md](PRESETS.md#overrides-and-holds)). #15 (hippo vs rhino) joined with the white rhinoceros (#187, §4.14).
- **Flight (#169).** Tuned under model 1. Model 2 gives it flight traits (§11.6) and re-checks it in [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197).

| Free trait        | Unit  |   min |  mode |   max | Basis | Source / rationale                                                  |
| ----------------- | ----- | ----: | ----: | ----: | :---: | ------------------------------------------------------------------- |
| `mass`            | kg    | 1,300 | 1,500 | 3,200 |   L   | Wild adults 1,300–3,200 kg (ADW); bull mean 1.48 t (via Wikipedia). |
| `bodyRadius`      | m     |     1 |  1.15 |  1.55 |   D   | Buffalo 0.7 / 0.85 / 1 m × (mass ratio)^(1/3).                      |
| `turnRate`        | deg/s |    40 |    70 |   120 | **S** | Between the elephant and the buffalo.                               |
| `sprintSpeed`     | m/s   |     4 |     6 |   8.3 | **S** | U → S: ~8 m/s claimed, never measured (Hutchinson & Pringle 2024).  |
| `cruiseSpeed`     | m/s   |   0.8 |   1.2 |   1.8 | **S** | A walking trot; no measured speed.                                  |
| `sprintEndurance` | s     |    15 |    40 |   100 | **S** | "Several hundred metres" at speed (ADW, no measurement).            |
| `recoveryTime`    | s     |    60 |   120 |   300 | **S** | Elephant.                                                           |
| `strikeForce`     | kN    |     4 |     8 |    15 | **S** | U → S: ~8.1 kN for one female (unpublished); bull body weight × g.  |
| `strikeLethality` | HP/kN |     4 |     8 |    12 | **S** | Shared mapping for a toothed bite.                                  |
| `strikeInterval`  | s     |   1.5 |   2.5 |     5 | **S** | Lunging bites with a wide gape.                                     |
| `strikeReach`     | m     |   1.6 |   1.9 |   2.3 | **S** | Geometry: radius + head and open jaw.                               |
| `strikeArc`       | deg   |    30 |    50 |    80 | **S** | Buffalo, a little wider for the gape.                               |
| `strikeAccuracy`  | p     |   0.2 |  0.35 |  0.55 | **S** | Buffalo.                                                            |
| `shakeRate`       | 1/s   |  0.03 |  0.08 |   0.2 | **S** | Buffalo: short legs.                                                |
| `bleed`           | 1/s   | 0.001 | 0.003 | 0.006 | **S** | Brown bear: deep canine gashes.                                     |
| `morale`          | 0–1   |  0.65 |   0.8 |  0.95 | **S** | Elephant: considered highly aggressive.                             |
| `moraleLoss`      | 0–1   |  0.02 |  0.05 |   0.1 | **S** | Shared heavy placeholder (read only by social species).             |
| latch traits      |       |       |       |       |   –   | Inactive (neutral, §11.1): the hippo does not latch.                |

### 4.13 Raptor pack: _Utahraptor_ (free model only, #188)

The first social species built from its own source sheet with `defineFreeSpecies` (§11.5), with latch rows and pack-buff rows; the classic engine does not offer it. The id is `raptor` and the default animal is _Utahraptor ostrommaysi_. _Velociraptor_ and _Deinonychus_ variants are left for later. The full sheet, with the sensitivity range of every **S** value, its measured swing and the sources, is in [research/SPECIES.md §5.15](research/SPECIES.md#515-deinonychus-and-other-dromaeosaurids-pack-utahraptor-shipped-in-the-free-model-188); the calibration is in [research/CALIBRATION.md §15](research/CALIBRATION.md#15-raptor-pack-188).

- **Evidence.** The largest known dromaeosaurid, about 6–7 m long. Mass estimates run from 280 kg [Molina-Pérez & Larramendi 2019] and 290 kg [Zanno & Makovicky 2013] through 350–450 kg (the size of _Achillobator_) to "under 500 kg" [Kirkland 1993], all via [WP: Utahraptor]. The upper Yellow Cat Member of the Cedar Mountain Formation, Utah, dated 139–135 Ma [Joeckel 2019] or 130–125 Ma (Holtz), all via [WP: Utahraptor].
- **Bite (D).** No _Utahraptor_ bite estimate exists. The posterior bite of _Deinonychus_, 706 N [Sakamoto 2022], is scaled isometrically by (mass ÷ 75 kg)^(2/3): 1.7 / 2.15 / 2.5 kN. The much higher 4.1–8.2 kN that [Gignac 2010] inferred from bite marks is not used; Sakamoto argues the lower figure fits an animal of that size. Latch damage follows from the bite (§3.2 item 4): 3.4 / 9.5 / 20 HP/s.
- **Speed (S).** No estimate exists for _Utahraptor_. The authors of its description judged it slower than _Deinonychus_ and _Velociraptor_, about as fast as the iguanodonts it lived with, and later work reads it as an ambush hunter [WP: Utahraptor]. `sprintSpeed` 6 / 8 / 10.5 m/s: the maximum is the modelled top speed of _Dilophosaurus_ (430 kg, 10.5 m/s), the mode the modelled _T. rex_ (8 m/s), both [Sellers & Manning 2007]; _Velociraptor_'s 10.8 m/s from the same paper belongs to a 20 kg animal.
- **Latching.** The "raptor prey restraint" model: leap on, pin the prey under body weight and hold it with the sickle claws [Fowler 2011]. A musculoskeletal model of the _Deinonychus_ foot found small claw forces, which supports holding prey smaller than the predator rather than climbing much larger prey [Bishop 2019], so `latchChance` (0.1 / 0.25 / 0.5 **S**) sits below the lion's.
- **Group living and the pack buff (S).** At least seven individuals of different ages, from a hatchling to an adult, were found together in one sandstone block [WP: Utahraptor, citing Kirkland], so the model treats it as social. Whether dromaeosaurids hunted cooperatively is contested: parallel trackways [Li 2007] against Komodo-like mobbing [Roach & Brinkman 2007] and different diets in young and adult _Deinonychus_ [Frederickson 2020]. The pack-buff rows therefore span no cooperation (0) to a lion-like pride (§11.4); the species guide says so.
- **Rout check (R4).** Preset #18 passes the rout check without an override: the losing raptors flee in 83 % of decided cases (limit 90 %), and the median is 155 s. The rout share rises with the head count, as it does for lions (CALIBRATION.md §15).
- **Glyph.** Body radius is the lion's 0.8 m scaled by (mass ÷ 180 kg)^(1/3) (**D**): 0.95 / 1.05 / 1.1 m. At 1 m and above the replay draws triangles, so most runs draw the raptors as triangles.
- **Content check.** `adSafe`: yes. Era: 139–125 Ma, so it shares no time with any other species in the roster and carries the what-if tag on the species guide, like _T. rex_. Overlap: with _T. rex_ "never met" (about 70 million years apart); with every living species and the woolly mammoth "never met". Korean counter 마리; no text-share symbol yet, so it falls back to 🔷 / 🔶 (an owner decision, as 🦖 is _T. rex_'s).
- **Presets.** `raptors-trex`, 12 v 1 (design §6 #18), ready in Simple mode with no override ([PRESETS.md](PRESETS.md#fixture)).
- **Flight (#169).** Tuned under model 1. Model 2 gives it flight traits (§11.6) and re-checks it in [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197).

| Free trait        | Unit  |   min |  mode |  max | Basis | Source / rationale                                                         |
| ----------------- | ----- | ----: | ----: | ---: | :---: | -------------------------------------------------------------------------- |
| `mass`            | kg    |   280 |   400 |  500 |   L   | 280–290 kg to under 500 kg (via Wikipedia).                                |
| `bodyRadius`      | m     |  0.95 |  1.05 |  1.1 |   D   | Lion 0.8 m × (mass ÷ 180 kg)^(1/3).                                        |
| `turnRate`        | deg/s |    60 |   120 |  200 | **S** | A biped of 300–500 kg: between _T. rex_ (22–45) and the lion (90–300).     |
| `sprintSpeed`     | m/s   |     6 |     8 | 10.5 | **S** | No estimate; _T. rex_ and _Dilophosaurus_ models (Sellers & Manning 2007). |
| `cruiseSpeed`     | m/s   |   1.5 |   2.5 |    4 | **S** | Below the _Deinonychus_ row (2.5–6): heavier.                              |
| `sprintEndurance` | s     |    10 |    20 |   40 | **S** | An ambush hunter (via Wikipedia).                                          |
| `recoveryTime`    | s     |    30 |    60 |  120 | **S** | _Deinonychus_ row.                                                         |
| `strikeForce`     | kN    |   1.7 |  2.15 |  2.5 |   D   | _Deinonychus_ 706 N (Sakamoto 2022) × (mass ÷ 75 kg)^(2/3).                |
| `strikeLethality` | HP/kN |     4 |     8 |   12 | **S** | Shared pack mapping.                                                       |
| `strikeInterval`  | s     |     1 |   1.5 |  2.5 | **S** | Shared pack row.                                                           |
| `strikeReach`     | m     |   1.4 |   1.7 |    2 | **S** | Geometry: radius + head and neck.                                          |
| `strikeArc`       | deg   |    30 |    45 |   70 | **S** | Lion.                                                                      |
| `strikeAccuracy`  | p     |   0.3 |  0.45 |  0.6 | **S** | Lion.                                                                      |
| `latchChance`     | p     |   0.1 |  0.25 |  0.5 | **S** | Prey restraint (Fowler 2011); small claw force (Bishop 2019).              |
| `latchEndurance`  | s     |    15 |    30 |   60 | **S** | _Deinonychus_ row.                                                         |
| `latchDps`        | HP/s  |   3.4 |   9.5 |   20 |   D   | 2·F_min, 4.4·F_mode, 8·F_max (§3.2 item 4).                                |
| `shakeRate`       | 1/s   |   0.1 |  0.25 |  0.5 | **S** | Lion.                                                                      |
| `bleed`           | 1/s   | 0.001 | 0.004 | 0.01 | **S** | _Deinonychus_ row: prey restraint ends in blood loss (Fowler 2011).        |
| `morale`          | 0–1   |   0.3 |  0.55 |  0.8 | **S** | _Deinonychus_ row: pack hunting is debated.                                |
| `moraleLoss`      | 0–1   |  0.03 |  0.08 | 0.15 | **S** | _Deinonychus_ row.                                                         |
| pack buff         |       |       |       |      | **S** | §11.4: from no cooperation to the lion's mode.                             |

### 4.14 White rhinoceros (free model only, #187)

Built from its own source sheet with `defineFreeSpecies` (§11.5), like the hippo; the classic engine does not offer it. The id is `whiteRhino`. The full sheet, with the free trait names, the sensitivity range of every **S** value, its measured swings and the sources, is in [research/SPECIES.md §5.19](research/SPECIES.md#519-white-rhinoceros-heavy-batch-a-shipped-in-the-free-model-187); the calibration is in [research/CALIBRATION.md §16](research/CALIBRATION.md#16-white-rhinoceros-187).

- **Evidence.** Bulls average about 2,000–2,300 kg, cows 1,600–1,700 kg, up to 3,600 kg reliable; heavier on average than the hippo despite a large overlap [WP: White rhinoceros]. It trots and gallops [Alexander & Pond 1992]. The front horn, solid keratin, averages about 60 cm [WP: White rhinoceros]; it appears only as anatomy.
- **Unverified value turned into S.** Top speed: "up to 40 km/h for short periods" is repeated without a measurement [ADW; SDZWA], so `sprintSpeed` is 5 / 7 / 11.1 m/s **S** with the claim as the maximum and ADW's 24 km/h running speed as the mode. Horn force has no measurement either: `strikeForce` is 6 / 12 / 20 kN **S**, anchored on body weight like the elephant's and the hippo's. Calibration shows the speed matters little (+2.6 pp against the elephant, 0.0 pp against the hippo) and the horn force a lot (+35.8 and +50.2 pp).
- **Model.** A heavy, solitary striker: the most social rhino, but groups are cows with calves and adult bulls are solitary [WP: White rhinoceros], so it gets no pack buff; it strikes in a frontal cone and does not latch. `hide` 0.3 (**S**, the elephant's value: tough skin) and `intimidation` 1.
- **Glyph.** Body radius is the buffalo's scaled by (mass ratio)^(1/3) (**D**): 1.1 / 1.25 / 1.6 m, so the replay always draws the rhino as a triangle.
- **Content check.** `adSafe`: yes; no shipped text mentions the horn trade. Era: extant. Overlap: documented with the elephant (young orphan bulls killed up to 49 white rhinos at Pilanesberg [Slotow & van Dyk 2001], which stopped once older bulls were introduced [Slotow 2000]) and with lions and spotted hyenas (calves, rarely adults [WP; ADW]); free mode has no badge for either. With the hippo and every other living species "no recorded encounter"; with _T. rex_ and _Utahraptor_ "never met"; with the woolly mammoth and _H. erectus_ "no recorded overlap". No what-if tag. Korean counter 마리; text-share symbol 🦏.
- **Presets.** `elephant-rhino`, 1 v 1 (design §6 #14), and `hippo-rhino`, 1 v 1 (#15, close in the fixture), both ready in Simple mode through the one-on-one rout override ([PRESETS.md](PRESETS.md#overrides-and-holds)).
- **Flight (#169).** Tuned under model 1. Model 2 gives it flight traits (§11.6) and re-checks it in [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197).

| Free trait        | Unit  |   min |  mode |   max | Basis | Source / rationale                                                                            |
| ----------------- | ----- | ----: | ----: | ----: | :---: | --------------------------------------------------------------------------------------------- |
| `mass`            | kg    | 1,600 | 2,000 | 3,600 |   L   | Cow mean 1,600–1,700 kg; bull mean 2,000–2,300 kg; 3,600 kg reliable maximum (via Wikipedia). |
| `bodyRadius`      | m     |   1.1 |  1.25 |   1.6 |   D   | Buffalo 0.7 / 0.85 / 1 m × (mass ratio)^(1/3).                                                |
| `turnRate`        | deg/s |    40 |    80 |   140 | **S** | Between the hippo and the buffalo: it gallops.                                                |
| `sprintSpeed`     | m/s   |     5 |     7 |  11.1 | **S** | U → S: 40 km/h for short periods claimed, never measured (ADW).                               |
| `cruiseSpeed`     | m/s   |   0.8 |   1.2 |     2 | **S** | Buffalo.                                                                                      |
| `sprintEndurance` | s     |    15 |    40 |   100 | **S** | Hippo: "for short periods" (ADW).                                                             |
| `recoveryTime`    | s     |    60 |   120 |   300 | **S** | Elephant.                                                                                     |
| `strikeForce`     | kN    |     6 |    12 |    20 | **S** | Horn force, no measurement; body weight at the mode as the maximum.                           |
| `strikeLethality` | HP/kN |     4 |     8 |    12 | **S** | Buffalo: a pointed horn.                                                                      |
| `strikeInterval`  | s     |   1.5 |   2.5 |     5 | **S** | Hippo: heavy head strikes.                                                                    |
| `strikeReach`     | m     |   1.7 |     2 |   2.5 | **S** | Geometry: radius + head and front horn.                                                       |
| `strikeArc`       | deg   |    30 |    45 |    70 | **S** | Buffalo.                                                                                      |
| `strikeAccuracy`  | p     |  0.15 |   0.3 |   0.5 | **S** | Elephant: very poor eyesight.                                                                 |
| `shakeRate`       | 1/s   |  0.03 |  0.08 |   0.2 | **S** | Buffalo: short legs.                                                                          |
| `bleed`           | 1/s   | 0.001 | 0.002 | 0.005 | **S** | Buffalo: horn punctures.                                                                      |
| `morale`          | 0–1   |   0.6 |  0.75 |   0.9 | **S** | Buffalo: generally non-aggressive.                                                            |
| `moraleLoss`      | 0–1   |  0.02 |  0.05 |   0.1 | **S** | Shared heavy placeholder (read only by social species).                                       |
| latch traits      |       |       |       |       |   –   | Inactive (neutral, §11.1): the rhino does not latch.                                          |

### 4.15 _Spinosaurus_, land duel (free model only, #185)

Built from its own source sheet with `defineFreeSpecies` (§11.5), like the white rhino; the classic engine does not offer it. The id is `spinosaurus` (_Spinosaurus aegyptiacus_). The full sheet, with the free trait names, the sensitivity range of every **S** value, its measured swings and the sources, is in [research/SPECIES.md §5.8](research/SPECIES.md#58-spinosaurus-heavy-deferred-shipped-in-the-free-model-as-a-land-duel-185); the calibration is in [research/CALIBRATION.md §17](research/CALIBRATION.md#17-spinosaurus-185).

- **Land duel.** The free model has no water (M9 in §8), so _Spinosaurus_ fights on land only. The play page shows the label "semi-aquatic; land duel" (`matchup.landDuel`, ko/en) under the matchup whenever it is on a side, in Simple and Advanced mode, and its species-guide card repeats it. No mechanic was added: heavy against heavy is already a free-model duel.
- **A contested body plan.** It was described as semi-aquatic and quadrupedal on land [Ibrahim 2014] and as a tail-propelled swimmer [Ibrahim 2020]; later models put its center of mass over the hips and read it as a biped that waded and could not dive [Henderson 2018; Sereno 2022], a shoreline generalist rather than a pursuit predator [Hone & Holtz 2021]; a bone-density study argued for subaqueous foraging [Fabbri 2022], disputed by [Myhrvold 2024]. On land only posture and speed enter the model, and both are **S** with wide ranges.
- **Evidence.** Mass 6,000 / 7,400 / 9,000 kg **L**: Sereno 2022's flesh model weighs 7,390–8,013 kg depending on air space; Dal Sasso 2005 gave 7–9 t (via [WP: Spinosaurus]); skull-length estimates of 12–20.9 t are left out. Bite 4.8 / 8.35 / 11.9 kN **L**: Sakamoto 2022's anterior and posterior estimates, with the midpoint as the mode; fast-closing jaws, several times weaker than _T. rex_'s 25.4 / 48.5 kN in the same study [Sakamoto 2022]. Top speed 2 / 4 / 6 m/s **S**: no estimate exists, the hind limbs are short. Calibration shows the contested posture matters little on land (speed +0.3 pp, turn rate +0.2 pp against _T. rex_) and the strike values most (strike interval −13.1 pp, lethality +7.8 pp).
- **Model.** A heavy, solitary striker with no latch and no pack buff; `hide` 1 and `intimidation` 1 (**S**, as _T. rex_). Lethality 3 / 6 / 10 HP/kN **S**, below the shared mapping: conical teeth without serrations, for gripping fish.
- **Glyph.** Body radius is _T. rex_'s scaled by (mass ratio)^(1/3) (**D**): 2.05 / 2.45 / 2.95 m, so the replay draws it as a triangle.
- **Content check.** `adSafe`: yes. Era: 100–94 Ma (Cenomanian, North Africa [WP: Spinosaurus]), so it shares no time with any other species in the roster and carries the what-if tag on the species guide, like _T. rex_ and _Utahraptor_. Overlap: "never met" with every species, _T. rex_ included (about 30 million years later, in North America). Korean counter 마리; no text-share symbol, so it falls back to 🔷 / 🔶 (🦖 is _T. rex_'s; an owner decision, as for the raptor). The film that popularised the _T. rex_ pairing is not named in any shipped text.
- **Presets.** `trex-spinosaurus`, 1 v 1 (design §6 #12), ready in Simple mode through the one-on-one rout override ([PRESETS.md](PRESETS.md#overrides-and-holds)). Not close: _T. rex_ wins 96.5 %.
- **Flight (#169).** Tuned under model 1. Model 2 gives it flight traits (§11.6) and re-checks it in [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197).

| Free trait        | Unit  |   min |  mode |   max | Basis | Source / rationale                                               |
| ----------------- | ----- | ----: | ----: | ----: | :---: | ---------------------------------------------------------------- |
| `mass`            | kg    | 6,000 | 7,400 | 9,000 |   L   | Sereno 2022: 7,390 kg; Dal Sasso 2005: 7–9 t; older surveys 6 t. |
| `bodyRadius`      | m     |  2.05 |  2.45 |  2.95 |   D   | _T. rex_ 2 / 2.5 / 3 m × (mass ratio)^(1/3).                     |
| `turnRate`        | deg/s |    15 |    22 |    32 | **S** | Long body, no agility data; below _T. rex_.                      |
| `sprintSpeed`     | m/s   |     2 |     4 |     6 | **S** | No estimate; short hind limbs, a slow biped or a quadruped.      |
| `cruiseSpeed`     | m/s   |   0.6 |     1 |   1.4 | **S** | Below _T. rex_.                                                  |
| `sprintEndurance` | s     |    20 |    60 |   180 | **S** | _T. rex_.                                                        |
| `recoveryTime`    | s     |    60 |   120 |   300 | **S** | _T. rex_.                                                        |
| `strikeForce`     | kN    |   4.8 |  8.35 |  11.9 |   L   | Sakamoto 2022: 4.8 kN anterior, 11.9 kN posterior.               |
| `strikeLethality` | HP/kN |     3 |     6 |    10 | **S** | Conical, unserrated teeth for gripping fish.                     |
| `strikeInterval`  | s     |     1 |     2 |   3.5 | **S** | Fast-closing jaws (Sakamoto 2022).                               |
| `strikeReach`     | m     |     5 |     6 |     7 | **S** | Geometry: radius + neck + head (Sereno 2022, Table 7).           |
| `strikeArc`       | deg   |    25 |    40 |    60 | **S** | Narrow snout.                                                    |
| `strikeAccuracy`  | p     |  0.25 |  0.45 |  0.65 | **S** | No data.                                                         |
| `shakeRate`       | 1/s   |  0.05 |  0.12 |  0.25 | **S** | _T. rex_.                                                        |
| `bleed`           | 1/s   | 0.002 | 0.004 | 0.008 | **S** | _T. rex_.                                                        |
| `morale`          | 0–1   |   0.7 |  0.85 |  0.95 | **S** | _T. rex_.                                                        |
| `moraleLoss`      | 0–1   |  0.02 |  0.05 |   0.1 | **S** | Shared heavy placeholder (read only by social species).          |
| latch traits      |       |       |       |       |   –   | Inactive (neutral, §11.1): it does not latch.                    |

### 4.16 _Triceratops_ (free model only, #189)

Built from its own source sheet with `defineFreeSpecies` (§11.5), like the white rhino; the classic engine does not offer it. The id is `triceratops` (_Triceratops horridus_; _T. prorsus_ is covered by the same ranges). The full sheet, with the free trait names, the sensitivity range of every **S** value, its measured swings and the sources, is in [research/SPECIES.md §5.20](research/SPECIES.md#520-triceratops-heavy-batch-a-shipped-in-the-free-model-189); the calibration is in [research/CALIBRATION.md §18](research/CALIBRATION.md#18-triceratops-189).

- **Evidence.** About 8–9 m long, "up to 6–10 t"; the specimen "Kelsey", 6.7–7.3 m long, was estimated at about 5.4 t by the Black Hills Institute [WP: Triceratops], so `mass` is 5,400 / 8,000 / 10,000 kg **L**, the mode at the midpoint of 6–10 t. Skull about 2 m in Kelsey and up to 2.5 m; brow horns about 1 m [WP: Triceratops]. Forelimbs held nearly upright, like a rhinoceros, and a running speed "significantly" above the elephants' and "broadly similar to that of rhinos" [Paul & Christiansen 2000, abstract].
- **Unmeasured values as S.** `sprintSpeed` 4.5 / 7 / 9.7 m/s **S**: the elephant's mode as the minimum, the rhino's mode as the mode, and 35 km/h, the upper figure of popular sources that cite no study, as the maximum. Horn force has no measurement: `strikeForce` 24 / 47 / 78 kN **S**, anchored on body weight at the mode mass like the rhino's and the hippo's (0.3, 0.6 and 1.0 times 78.5 kN). Lethality uses the pointed-horn mapping of the buffalo and the white rhino, 4 / 8 / 12 HP/kN. Calibration shows the strike values decide the duel with _T. rex_ (strike interval −53.2 pp, horn force +49.3 pp, lethality +46.1 pp, accuracy +45.1 pp over their ranges), the mass range a lot (+24.9 pp) and the speed barely (+1.1 pp).
- **Horn use.** Healed _Tyrannosaurus_ tooth marks on a broken brow horn and on the squamosal show that at least one _Triceratops_ survived a head-on encounter; which animal attacked is unknown [Happ 2008, via WP and a search summary]. Lesions on the frill are more common than in _Centrosaurus_, consistent with horn combat between _Triceratops_ [Farke 2009]. A 2026 finite-element study finds the brow horns under low-to-moderate stress in simulated combat [Ames 2026, abstract]. The model's strike is a frontal horn blow.
- **Model.** A heavy, solitary striker with no latch and no pack buff. Herding is not supported: "there is currently little evidence to suggest that they lived in herds"; the only _Triceratops_-dominated bonebed holds three juveniles [Mathews 2009, via WP], and a group of three of different sizes found in 2012 may be a family [WP: Triceratops]. `hide` 0.5 (**S**, the buffalo's value: large scales up to 9 cm and a solid frill [WP]) and `intimidation` 1.
- **Glyph.** Body radius is the buffalo's scaled by (mass ratio)^(1/3) (**D**): 1.65 / 2 / 2.25 m, so the replay draws it as a triangle.
- **Content check.** `adSafe`: yes. Era: 68–66 Ma (late Maastrichtian, western North America [WP: Triceratops]), the same as _T. rex_. Overlap with _T. rex_: **documented** (the healed bite above, and _T. rex_ feeding traces on a _Triceratops_ pelvis [Erickson & Olson 1996, via WP]); free mode has no matchup badge, so preset #13 carries the `documented` tag instead. With every living species and the woolly mammoth "never met", with _Utahraptor_ and _Spinosaurus_ "never met". It shares time with _T. rex_, so neither carries the what-if tag any more: _T. rex_ lost it with this species. Korean counter 마리; no text-share symbol exists for a horned dinosaur, so it falls back to 🔷 / 🔶.
- **Presets.** `trex-triceratops`, 1 v 1 (design §6 #13), ready in Simple mode through the one-on-one rout override ([PRESETS.md](PRESETS.md#overrides-and-holds)). Close in the fixture: _T. rex_ 61.5 %, _Triceratops_ 38.5 %.
- **Flight (#169).** Tuned under model 1. Model 2 gives it flight traits (§11.6) and re-checks it in [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197).

| Free trait        | Unit  |   min |  mode |    max | Basis | Source / rationale                                                      |
| ----------------- | ----- | ----: | ----: | -----: | :---: | ----------------------------------------------------------------------- |
| `mass`            | kg    | 5,400 | 8,000 | 10,000 |   L   | "Kelsey" 5.4 t (Black Hills Institute); 6–10 t overall (via Wikipedia). |
| `bodyRadius`      | m     |  1.65 |     2 |   2.25 |   D   | Buffalo 0.7 / 0.85 / 1 m × (mass ratio)^(1/3).                          |
| `turnRate`        | deg/s |    30 |    50 |     90 | **S** | Elephant: a quadruped of similar mass.                                  |
| `sprintSpeed`     | m/s   |   4.5 |     7 |    9.7 | **S** | Faster than elephants, like rhinos (Paul & Christiansen 2000).          |
| `cruiseSpeed`     | m/s   |   0.8 |   1.2 |      2 | **S** | White rhino.                                                            |
| `sprintEndurance` | s     |    15 |    40 |    100 | **S** | White rhino.                                                            |
| `recoveryTime`    | s     |    60 |   120 |    300 | **S** | White rhino and elephant.                                               |
| `strikeForce`     | kN    |    24 |    47 |     78 | **S** | Horn force, no measurement; body weight at the mode as the maximum.     |
| `strikeLethality` | HP/kN |     4 |     8 |     12 | **S** | Buffalo and white rhino: pointed horns.                                 |
| `strikeInterval`  | s     |   1.5 |   2.5 |      5 | **S** | White rhino: heavy head strikes.                                        |
| `strikeReach`     | m     |   3.2 |     4 |    4.8 | **S** | Geometry: radius + skull (1.5 / 2 / 2.5 m).                             |
| `strikeArc`       | deg   |    30 |    45 |     70 | **S** | Buffalo and white rhino.                                                |
| `strikeAccuracy`  | p     |   0.2 |  0.35 |   0.55 | **S** | Buffalo: no data on eyesight.                                           |
| `shakeRate`       | 1/s   |  0.03 |  0.08 |    0.2 | **S** | Buffalo and white rhino.                                                |
| `bleed`           | 1/s   | 0.001 | 0.002 |  0.005 | **S** | White rhino.                                                            |
| `morale`          | 0–1   |   0.6 |  0.75 |    0.9 | **S** | Buffalo and white rhino.                                                |
| `moraleLoss`      | 0–1   |  0.02 |  0.05 |    0.1 | **S** | Shared heavy placeholder (read only by social species).                 |
| latch traits      |       |       |       |        |   –   | Inactive (neutral, §11.1): it does not latch.                           |

## 5. Documented match-ups

The matchup badge marks a pairing **documented** when field observations exist (`DOCUMENTED_MATCHUPS` in `src/sim/species.ts`), **never met** only when geological time separates the species (every _T. rex_ pairing: both eras dated and disjoint, or an extinct species gone for at least 5 Ma against a living one), **no recorded encounters** (`undocumented`) when they lived at the same time and place, and **기록된 조우 없음 / No recorded overlap** (`unrecorded`) when a recently extinct species meets a living one whose overlap is not established. Extant species carry no first-appearance date, so the sourced overlaps are listed in `COEXISTING_MATCHUPS` (below); every other pairing of the mammoth or _H. erectus_ with a living species is `unrecorded`, never "never met". The badge links to the matching section of the model page (`/model/#matchup-<anchor>`). Documented match-ups are still heavily simplified.

### Elephants and lions

Adults are "considered invulnerable to predation" and mob lions [WP: African bush elephant]. At Savuti (Chobe), lions killed 74 elephants in 1993–96, 26 of them older than nine [Joubert 2006, via WP]. A 30-lion pride killed about one elephant every three days in the late dry season; 7 of 8 victims were 4–11 years old [Power & Compion 2009].

### Buffalo and lions

Lions are the buffalo's main predator. A pride isolates one animal, attacks the rear and suffocates it with a bite to the nose; in other cases the buffalo drives off or kills lions, and large herds protect against lions in open areas [WP: African buffalo]. Male lions mainly capture buffalo [Funston 2001].

### Buffalo and hyenas

Spotted hyenas occasionally take adult buffalo bulls [WP: Spotted hyena]. Rare in the field; the model favours the hyenas far more (§7).

### Brown bears and wolves

Brown bears regularly take wolf kills, and most carcass conflicts end without bloodshed [WP: Brown bear]. The first recorded grizzly kill of an adult wolf in the western US was published in 2008 [Jimenez 2008].

### Brown bears and tigers

In the Russian Far East, Amur tigers attacked brown and black bears in 32 recorded cases (1944–59); bears killed female tigers or cubs in 4 [WP: Brown bear]. Field records mainly concern subadult or denning bears.

### Extinct species that shared a time and place with living ones

These pairings are labelled **no recorded encounters**: the fossil records overlap, but no encounter of the modelled kind is recorded (`COEXISTING_MATCHUPS`).

| Pairing                                         | Overlap                                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| _H. erectus_ (heavy) and spotted hyenas         | _Crocuta crocuta_ in southern Africa from about 2.1 Ma, common 2.0–1.5 Ma [Reynolds 2010, via WP: Spotted hyena]         |
| _H. erectus_ (heavy) and tigers                 | Tiger fossils in the Ngandong fauna with the last _H. erectus_ [WP: Panthera tigris soloensis; Rizal 2020]               |
| African bush elephants and _H. erectus_ (pack)  | Earliest possible _Loxodonta africana_ at Omo, 2.44–2.27 Ma [Sanders 2023, via WP: African bush elephant]                |
| Woolly mammoths and gray wolves                 | _Canis lupus_ from about 406 ka [Iurino 2022, via WP: Wolf]; wolves took juvenile and weak mammoths [WP: Woolly mammoth] |
| Woolly mammoths and spotted hyenas              | Eurasian cave hyenas (_Crocuta_) for at least a million years [WP: Spotted hyena; WP: Woolly mammoth]                    |
| Woolly mammoths and _H. erectus_ (both extinct) | The era rule finds the overlap (0.4–0.11 Ma); no shared site is known                                                    |

**Unconfirmed overlaps.** The other extinct–living pairings with _H. erectus_ (lions, wolves, buffalo, brown bears) and the mammoth (lions, tigers) are `unrecorded`: the badge says only that no overlap is recorded. Some of them, such as lions and _H. erectus_ in Africa, probably overlapped, but no source checked for this work places them at the same time and place (the East African lion fossil found in this search, the Natodomeri skull of about 200 ka [Manthi 2017, Abs], is not tied to an _H. erectus_ site), so lions are not in `COEXISTING_MATCHUPS`.

## 6. Compatibility rules

1. **Every v1 share link reproduces bit-identically**: same design matrix, same battle RNG streams, same summaries, aggregate and replay trace. `tests/v1-golden.test.ts` checks six v1 fragments (including out-of-v1-bounds values, a payload without a version and one that overrides every parameter) against fixtures captured on `main` before the change (`tests/fixtures/v1-golden.json`). Never regenerate that fixture.
2. Still 22 sampled parameters, in the v1 order. LHS columns are generated column by column from one stream, so a future parameter may only be **appended**, with `individual: false`, and per-animal draws in `simulateBattle` must never be inserted before existing ones.
3. A new mechanic is either a species constant whose _T. rex_/tiger value is an exact identity (×1, +0, a disabled branch) or an appended parameter, and it draws no random numbers when inactive. `hide` is applied as `dps × DT × hide`, so `× 1` is exact in IEEE-754; `intimidation` multiplies `woundMoraleLoss`, `throwMoraleLoss` and the `recoverMinTime` that follows a hit (a throw keeps the full `recoverMinTime`) and is exactly 1 for every species that shipped before #47 (`tests/species.test.ts` checks this with `Object.is`); `radius` for the tiger is 0.8 m, the former engine constant.
4. _T. rex_ and the tiger keep their v1 bounds forever: the engine clamps every per-animal value to the bounds, so widening them would change v1 results whose ranges touch a bound (for example `tiger.mass` max 500 × an individual factor of 1.3).

Share payload v2: `{"v":2,"heavy":"elephant","pack":"lion","heavyCount":5,"packCount":30,"params":{"pack.dps":[2,6,10]}}`. Params are diffed against the selected species' presets. Unknown species ids fall back to `trex`/`tiger`. A v1 payload (no `v`, or `v: 1`) is renamed key by key (`trexCount` → `heavyCount`, `tigerCount` → `packCount`, `tigerTactic` → `packTactic`, `trex.*` → `heavy.*`, `tiger.*` → `pack.*`); keys v1 could not carry are dropped, as v1 dropped them.

## 7. Calibration notes

**Method.** 200 runs per matchup with the defaults (seed 20261019, LHS, CV 0.08, 600 m arena, 1,200 s cap, `flank`, morale on), computed with the shipped engine. 95 % confidence intervals are about ±7 percentage points at mid probabilities. These are model statements, not predictions.

| Matchup                  | Class      | Heavy wins | Pack wins | Draw | Median duration | Reality check                                                    |
| ------------------------ | ---------- | ---------: | --------: | ---: | --------------: | ---------------------------------------------------------------- |
| 5 elephants vs 30 lions  | documented |       98 % |       0 % |  3 % |           338 s | Herds hold, as expected                                          |
| 1 elephant vs 27 lions   | documented |       60 % |      32 % |  9 % |           557 s | Lone adult cow; 11 % without `hide` — adults rarely taken        |
| 1 buffalo vs 6 lions     | documented |       40 % |      60 % |  1 % |           172 s | A classic hunt; 9 % buffalo wins without `hide`                  |
| 10 buffalo vs 12 lions   | documented |      100 % |       0 % |  0 % |            69 s | Herds protect in the open                                        |
| 1 buffalo vs 15 hyenas   | documented |        5 % |      96 % |  0 % |            45 s | **Too easy for hyenas**; field kills of bulls are rare           |
| 1 brown bear vs 8 wolves | documented |       56 % |      44 % |  1 % |           151 s | Bears usually dominate; 21 % without `hide`                      |
| 1 brown bear vs 1 tiger  | documented |       88 % |       0 % | 13 % |            42 s | A lone tiger never kills; latch/retreat handicaps solo attackers |
| 1 _T. rex_ vs 10 tigers  | never met  |       91 % |       8 % |  2 % |           370 s | Baseline                                                         |
| 1 _T. rex_ vs 30 lions   | never met  |       13 % |      88 % |  0 % |           203 s | Fantasy                                                          |
| 1 _T. rex_ vs 50 wolves  | never met  |       45 % |      56 % |  0 % |           242 s | Fantasy                                                          |

**Woolly mammoth and _Homo erectus_** ([#47](https://github.com/VinylStage/trex_vs_tiger_sim/issues/47); same method, 200 runs each, computed on this branch with `intimidation` = 0.02 for the heavy _H. erectus_). "Heavy wins" includes every run in which all attackers fled; the mean numbers of attackers incapacitated (`packKilled` in the code) and fled are given because flight, not incapacitation, decides most pack-of-hominin runs.

| Matchup                                 | Class      | Heavy wins | Pack wins | Draw | Median duration | Pack incapacitated / fled (mean) | Reality check                                                   |
| --------------------------------------- | ---------- | ---------: | --------: | ---: | --------------: | -------------------------------: | --------------------------------------------------------------- |
| 1 mammoth vs 12 wolves (preset)         | no record  |       92 % |       0 % |  8 % |           309 s |                       1.3 / 10.6 | Adults "could effectively defend themselves"; plausible         |
| 1 mammoth vs 30 wolves                  | no record  |       91 % |       4 % |  5 % |           331 s |                       1.3 / 28.6 | Morale routs large packs before damage adds up                  |
| 1 mammoth vs 15 hyenas                  | no record  |       85 % |       2 % | 14 % |           307 s |                       0.9 / 14.0 | —                                                               |
| 1 mammoth vs 20 lions                   | unrecorded |       77 % |      11 % | 13 % |           689 s |                       2.2 / 17.1 | No sourced overlap (cave lions are another species)             |
| 1 _T. rex_ vs 100 _H. erectus_ (preset) | never met  |       92 % |       6 % |  2 % |           302 s |                       1.8 / 96.4 | Fantasy; nearly every attacker flees                            |
| 1 _T. rex_ vs 300 _H. erectus_          | never met  |       36 % |      65 % |  0 % |           187 s |                      0.7 / 199.0 | Numbers win once total damage outpaces routing                  |
| 1 _T. rex_ vs 30 _H. erectus_           | never met  |       96 % |       0 % |  5 % |           249 s |                       2.1 / 27.9 | —                                                               |
| 1 elephant vs 30 _H. erectus_           | no record  |       98 % |       0 % |  3 % |           225 s |                       1.5 / 28.4 | Unarmed hominins do not bring down an adult elephant; plausible |
| 1 mammoth vs 30 _H. erectus_            | no record  |       97 % |       0 % |  3 % |           241 s |                       1.6 / 28.3 | As the elephant                                                 |
| 1 buffalo vs 20 _H. erectus_            | unrecorded |       92 % |       8 % |  0 % |           193 s |                       3.4 / 15.9 | —                                                               |
| 1 _H. erectus_ vs 8 wolves              | unrecorded |        0 % |     100 % |  0 % |            22 s |                        0.0 / 0.0 | An unarmed adult has no chance against a pack; plausible        |
| 1 _H. erectus_ vs 3 wolves              | unrecorded |        0 % |     100 % |  0 % |            30 s |                        0.0 / 0.0 | Plausible                                                       |
| 1 _H. erectus_ vs 1 wolf                | unrecorded |       57 % |      41 % |  3 % |           349 s |                        0.5 / 0.1 | Closer to even; still favours the hominin somewhat (see below)  |
| 1 _H. erectus_ vs 3 hyenas              | no record  |        0 % |     100 % |  0 % |            24 s |                        0.0 / 0.0 | Plausible                                                       |
| 1 _H. erectus_ vs 1 hyena               | no record  |       32 % |      60 % |  8 % |           420 s |                        0.2 / 0.1 | The hominin loses most runs                                     |
| 1 _H. erectus_ vs 1 tiger               | no record  |       12 % |      73 % | 15 % |           354 s |                        0.0 / 0.1 | The hominin loses most runs; draws are 20-minute stand-offs     |
| 1 _H. erectus_ vs 1 lion                | unrecorded |       14 % |      79 % |  8 % |           312 s |                        0.0 / 0.1 | The hominin loses most runs                                     |
| 1 _H. erectus_ vs 1 _H. erectus_        | no record  |       79 % |      18 % |  4 % |           472 s |                        0.5 / 0.3 | The heavy role wins symmetric duels: a role artefact            |
| 1 _H. erectus_ vs 2 _H. erectus_        | no record  |        8 % |      92 % |  1 % |           195 s |                        0.2 / 0.0 | —                                                               |

Before `intimidation` (every heavy hit cost 0.25 morale), the same seed gave the hominin 98 % against one tiger, 99 % against one hyena and 100 % against one wolf: the lone predator fled after two or three bare-hand hits. The mammoth and pack-of-hominin rows are unchanged because only the heavy _H. erectus_ has `intimidation` ≠ 1.

Findings carried over from the research runs:

- **1 HP/kg makes mid-size heavies too fragile.** A 3.2 t elephant has only about 21 lions' worth of HP and no defence against riders except its frontal cone and shake-off. `hide` (elephant 0.3, buffalo 0.5, brown bear 0.5) moves the lone-heavy results to plausible levels while leaving juveniles vulnerable (a 0.9 t juvenile against 27 lions still loses in nearly every run). All `hide` values are **S**; calibrate against the qualitative targets above.
- **Wolves vs a lone buffalo** (a bison stand-in) give a sigmoidal curve: almost no kills for 1–3 wolves and a plateau from about 12, close to the 9–13-wolf plateau observed for wolves hunting bison [MacNulty 2014]. The model measures "kill within 20 minutes", the field data capture per encounter, so only the shape compares. This is a classic `flank` result: classic `direct` and the free model show no plateau at 9–13 (#168, [FREE-MATCHUPS.md §5.3](design/FREE-MATCHUPS.md#53-per-species-pack-buff-traits)).
- **`pack.dps` is the top Spearman driver** in almost every matchup (|ρ| 0.3–0.6), followed by `heavy.shakeRate` and `heavy.mass`. Per-species dps calibration is the priority.
- **Herd effects emerge** without herd rules: neighbours' cones cover each other's riders.

Findings from the mammoth and _Homo erectus_ runs:

- **Hit morale was a per-hit constant.** Every heavy hit took 0.25 of the attacker's morale whatever the damage, so bare-hand hits routed lone predators. The species constant `intimidation` (exactly 1 for every earlier species, so their results are bit-identical; 0.02 **S** for the heavy _H. erectus_) scales the hit and throw morale loss and the minimum recovery after a hit. With it, and with lower, **S** bare-hand lethality, accuracy and shake-off, a lone hominin loses most runs against one tiger (73 %), lion (79 %) or hyena (60 %). The brown bear vs 1 tiger row above still reflects the shared constant and is unchanged on purpose.
- **What `intimidation` cannot fix.** A heavy's hit still detaches a latched attacker and sends it to recover, so a lone predator rarely holds on long; the fights run 5–7 minutes and 8–15 % end as 20-minute stand-offs. Against one wolf the hominin still wins 57 %, mostly by slowly incapacitating it with many weak blows. A truer duel needs hits that do not always detach, or the role-free engine ([#50](https://github.com/VinylStage/trex_vs_tiger_sim/issues/50)).
- **Against a pack the hominin loses quickly**: 3 or 8 wolves and 3 hyenas win every run in under 30 s.
- **As attackers, hominins mostly flee.** `pack.dps` (|ρ| ≈ 0.6) and `pack.morale` dominate; large numbers (300 against one _T. rex_) win only because the total damage rate outruns routing.
- **Role asymmetry.** The same species on both sides does not give 50/50: one heavy _H. erectus_ beats one pack _H. erectus_ in 79 % of runs and loses to two in 92 %; the roles, not the species, decide this.
- **The mammoth behaves like a slightly better-insulated elephant.** Its `hide` (0.25) is **S**; against 12 wolves it holds in 92 % of runs, consistent with adults being rarely taken.

## 8. What the engine cannot express

| #   | Mechanic                        | Species that need it                      | Minimal proposal                                                                           | Status                                                               |
| --- | ------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| M1  | Species constants and labels    | all                                       | `radius`, weapon labels                                                                    | implemented                                                          |
| M2  | Thick skin, fat, fur            | elephant, buffalo, bears                  | `hide` multiplier on incoming pack damage                                                  | implemented                                                          |
| M3  | Hunt success ≠ "kill everyone"  | all documented matchups                   | Record the first heavy death per run; aggregate P(≥ 1 heavy killed) and time to first kill | open                                                                 |
| M4  | Herd mobbing / rescue           | buffalo, elephant                         | Heavy attacks also target attackers latched onto other heavies within reach                | implemented (free model 5, H2 of §11.7)                              |
| M5  | 360° close-range strikes        | bears, elephant (trunk), crocodile (tail) | Secondary weapon with reach ≈ radius + 1 m, half-arc 180°                                  | open                                                                 |
| M6  | Prey flees / escapes            | buffalo, elephant                         | Heavy leaves when HP is low and reaches the edge → outcome "escaped"                       | open                                                                 |
| M7  | Hit-and-run strikes             | Komodo dragon, wolves, wild dogs          | Pack attack mode `strike`: instant damage and a forced recovery                            | open                                                                 |
| M8  | Heavy grab-and-hold, death roll | crocodile                                 | Heavy pins one attacker                                                                    | open                                                                 |
| M9  | Terrain, water, ambush start    | crocodile, Spinosaurus                    | Water tiles, ambush spawn; spawn must stay identical for v1                                | open                                                                 |
| M10 | Heavy-vs-heavy duels            | Spinosaurus vs _T. rex_, bull elephants   | A symmetric mode with two heavy sides                                                      | open                                                                 |
| M11 | Numbers-dependent courage       | hyena (4 : 1 rule), wolves                | Morale change ∝ log(local pack count / local heavy count), 0 for the tiger                 | implemented in the free model (pack buff E4a; for herds H3 of §11.7) |

## 9. Content rules

- No living humans (_Homo sapiens_) and no domestic animals anywhere in the roster. Gorilla is excluded (not a predator, no heavy-vs-pack data).
- The one hominin, the extinct _Homo erectus_, is modelled unclothed, with no tools, weapons, fire or trained skill, from an average adult's physical capability. Every matchup with it shows the thought-experiment note under the badge (`matchup.thoughtExperiment`: a physical-capability thought experiment that does not depict or endorse real violence), and the model and parameter pages repeat it. Wording stays neutral (incapacitated, fled), with the scientific name only.
- Every species carries `adSafe`; a living-human species would be `false` and its matchups would load no ads ([ADSENSE.md §6](ADSENSE.md#6-per-matchup-ad-safety)). All current species are `true`.
- The replay keeps abstract glyphs and role colours for every species (heavy = blue triangle scaled from the species body radius, exactly 7 m for _T. rex_; pack = orange dot sized from `radius`); no gore.
- The species guide tags a species **만약에 / what-if** (design R15 (a)) when it shared no time with any other species in the roster, by the same era rule (`erasNeverMet`, the era part of `matchupClass`). Today that is _Utahraptor_ and _Spinosaurus_; _T. rex_ had it alone until _Triceratops_ (same era, §4.16) joined. A what-if species added later (capybara, emperor penguin) needs a different rule, which R15 leaves to batch B.
- Only pairings separated by geological time (_T. rex_) are labelled "never met"; a recently extinct species without a sourced overlap is "no recorded overlap" (`unrecorded`). Documented pairings link to sourced notes. Elephant and mammoth copy mentions tusks only as anatomy.
- Korean UI strings never put a particle after a species name; English strings use singular/plural forms chosen with `Intl.PluralRules`. Korean head counts use the counter `명` for _Homo erectus_ and `마리` for every animal (`speciesCounter`, the `{counter}` and `{heavyCounter}` placeholders); English has none.

## 10. References

Access: **[FT]** full text read; **[Abs]** abstract or search summary; **[WP]** via Wikipedia; **[MODEL]** already in `docs/MODEL.md`. Accessed 2026-10-19.

**Primary literature**

- **[Bishop 2019]** Bishop P.J. Testing the function of dromaeosaurid (Dinosauria, Theropoda) 'sickle claws' through musculoskeletal modelling and optimization. _PeerJ_ 7:e7577. <https://doi.org/10.7717/peerj.7577> [FT, via Europe PMC PMC6717499, read 2026-11-05]
- **[Alexander & Pond 1992]** Alexander R.McN., Pond C.M. Locomotion and bone strength of the white rhinoceros, _Ceratotherium simum_. _J. Zool._ 227:63–69. <https://doi.org/10.1111/j.1469-7998.1992.tb04344.x> [Abs]
- **[Hayward 2006]** Hayward M.W. Prey preferences of the spotted hyaena (_Crocuta crocuta_) and degree of dietary overlap with the lion (_Panthera leo_). _J. Zool._ 270:606–614. <https://doi.org/10.1111/j.1469-7998.2006.00183.x> [Abs]
- **[Hayward & Kerley 2005]** Hayward M.W., Kerley G.I.H. Prey preferences of the lion (_Panthera leo_). _J. Zool._ 267:309–322. <https://doi.org/10.1017/S0952836905007508> [Abs]
- **[Hayward 2012]** Hayward M.W., Jędrzejewski W., Jędrzejewska B. Prey preferences of the tiger _Panthera tigris_. _J. Zool._ 286:221–231. <https://doi.org/10.1111/j.1469-7998.2011.00871.x> [Abs]
- **[Hurst 1982a]** Hurst R.J., Øritsland N.A., Watts P.D. Body mass, temperature and cost of walking in polar bears. _Acta Physiol. Scand._ 115:391–395. <https://doi.org/10.1111/j.1748-1716.1982.tb07096.x> [Abs]
- **[Hurst 1982b]** Hurst R.J. et al. Polar bear locomotion: body temperature and energetic cost. _Can. J. Zool._ 60:40–44. <https://doi.org/10.1139/z82-005> [Abs]
- **[Miller 2015]** Miller S., Wilder J., Wilson R.R. Polar bear–grizzly bear interactions during the autumn open-water period in Alaska. _J. Mammal._ 96:1317–1325. <https://doi.org/10.1093/jmammal/gyv140> [Abs]
- **[Owen-Smith & Mills 2008]** Owen-Smith N., Mills M.G.L. Predator–prey size relationships in an African large-mammal food web. _J. Anim. Ecol._ 77:173–183. <https://doi.org/10.1111/j.1365-2656.2007.01314.x> [Abs]
- **[Valeix 2007]** Valeix M., Chamaillé-Jammes S., Fritz H. Interference competition and temporal niche shifts: elephants and herbivore communities at waterholes. _Oecologia_ 153:739–748. <https://doi.org/10.1007/s00442-007-0764-5> [Abs]
- **[Bates & Falkingham 2012]** Estimating maximum bite performance in _Tyrannosaurus rex_ using multi-body dynamics. _Biology Letters_ 8:660–664. <https://doi.org/10.1098/rsbl.2012.0056> [MODEL]
- **[Christiansen & Wroe 2007]** Bite forces and evolutionary adaptations to feeding ecology in carnivores. _Ecology_ 88:347–358. <https://doi.org/10.1890/0012-9658(2007)88[347:BFAEAT]2.0.CO;2> [WP]
- **[D'Amore 2011]** D'Amore D.C. et al. The effects of biting and pulling on the forces generated during feeding in the Komodo dragon. _PLoS ONE_ 6:e26226. <https://doi.org/10.1371/journal.pone.0026226> [FT]
- **[Erickson 2012]** Erickson G.M. et al. Insights into the ecology and evolutionary success of crocodilians revealed through bite-force and tooth-pressure experimentation. _PLoS ONE_ 7:e31781. <https://doi.org/10.1371/journal.pone.0031781> [FT]
- **[Fowler 2011]** The predatory ecology of _Deinonychus_ and the origin of flapping in birds. _PLoS ONE_ 6:e28964. <https://doi.org/10.1371/journal.pone.0028964> [FT, via Europe PMC PMC3237572, read 2026-11-05]
- **[Frederickson 2020]** Frederickson J.A., Engel M.H., Cifelli R.L. Ontogenetic dietary shifts in _Deinonychus antirrhopus_ (Theropoda; Dromaeosauridae): insights into the ecology and social behavior of raptorial dinosaurs through stable isotope analysis. _Palaeogeogr. Palaeoclimatol. Palaeoecol._ 552:109780. <https://doi.org/10.1016/j.palaeo.2020.109780> [Abs, search summary]
- **[Fry 2009]** A central role for venom in predation by _Varanus komodoensis_. _PNAS_ 106:8969–8974. <https://doi.org/10.1073/pnas.0810883106> [Abs]
- **[Funston 2001]** Funston P.J., Mills M.G.L., Biggs H.C. Factors affecting the hunting success of male and female lions in the Kruger National Park. _J. Zool._ 253:419–431. <https://doi.org/10.1017/S0952836901000395> [Abs]
- **[Gignac 2010]** A description of _Deinonychus antirrhopus_ bite marks and estimates of bite force using tooth indentation simulations. _J. Vert. Paleontol._ 30:1169–1177. <https://doi.org/10.1080/02724634.2010.483535> [Abs]
- **[Bramble & Lieberman 2004]** Endurance running and the evolution of _Homo_. _Nature_ 432:345–352. <https://doi.org/10.1038/nature03052> [Abs; sprint figures via Nature News 2004]
- **[Cunningham 2018]** Cunningham D.L., Graves R.R., Wescott D.J., McCarthy R.C. The effect of ontogeny on estimates of KNM-WT 15000's adult body size. _J. Hum. Evol._ 121:119–127. <https://doi.org/10.1016/j.jhevol.2018.04.002> [WP]
- **[Garvin 2017]** Garvin H.M. et al. Body size, brain size, and sexual dimorphism in _Homo naledi_ from the Dinaledi Chamber. _J. Hum. Evol._ 111:119–138. <https://doi.org/10.1016/j.jhevol.2017.06.010> [Abs]
- **[Grabowski 2015]** Grabowski M., Hatala K.G., Jungers W.L., Richmond B.G. Body mass estimates of hominin fossils and the evolution of human body size. _J. Hum. Evol._ 85:75–93. <https://doi.org/10.1016/j.jhevol.2015.05.005> [Abs]
- **[Hubel 2016a]** Hubel T.Y. et al. Energy cost and return for hunting in African wild dogs and cheetahs. _Nat. Commun._ 7:11034. <https://doi.org/10.1038/ncomms11034> [FT]
- **[Hubel 2016b]** Hubel T.Y. et al. Additive opportunistic capture explains group hunting benefits in African wild dogs. _Nat. Commun._ 7:11033. <https://doi.org/10.1038/ncomms11033> [FT abstract and introduction]
- **[Hutchinson 2003]** Hutchinson J.R. et al. Are fast-moving elephants really running? _Nature_ 422:493–494. <https://doi.org/10.1038/422493a> [Abs]
- **[Hutchinson 2006]** Hutchinson J.R. et al. The locomotor kinematics of Asian and African elephants: changes with speed and size. _J. Exp. Biol._ 209:3812–3827. <https://doi.org/10.1242/jeb.02443> [Abs]
- **[Hutchinson & Pringle 2024]** Hutchinson J.R., Pringle E.V. Footfall patterns and stride parameters of Common hippopotamus (_Hippopotamus amphibius_) on land. _PeerJ_ 12:e17675. <https://doi.org/10.7717/peerj.17675> [FT]
- **[Hutchinson 2019]** Divergent evolution of terrestrial locomotor abilities in extant Crocodylia. _Sci. Rep._ <https://doi.org/10.1038/s41598-019-55768-6> [FT]
- **[Iurino 2022]** Iurino D.A. et al. A Middle Pleistocene wolf from central Italy provides insights on the first occurrence of _Canis lupus_ in Europe. _Sci. Rep._ 12:2882. <https://doi.org/10.1038/s41598-022-06812-5> [WP]
- **[Jimenez 2008]** Gray wolves, _Canis lupus_, killed by cougars, _Puma concolor_, and a grizzly bear, _Ursus arctos_, in Montana, Alberta, and Wyoming. _Can. Field-Nat._ 122:76–78. <https://doi.org/10.22621/cfn.v122i1.550> [Abs]
- **[Joubert 2006]** Hunting behaviour of lions (_Panthera leo_) on elephants (_Loxodonta africana_) in the Chobe National Park, Botswana. _Afr. J. Ecol._ 44:279–281. <https://doi.org/10.1111/j.1365-2028.2006.00626.x> [WP]
- **[Larramendi 2017]** Larramendi A., Palombo M.R., Marano F. Reconstructing the life appearance of a Pleistocene giant: size, shape, sexual dimorphism and ontogeny of _Palaeoloxodon antiquus_ from Neumark-Nord 1 (Germany). _Boll. Soc. Paleontol. Ital._ 56(3):299–317. <https://doi.org/10.4435/BSPI.2017.29> [WP; the woolly mammoth averages are a comparison in this paper]
- **[Larramendi 2016]** Shoulder height, body mass and shape of proboscideans. _Acta Palaeontol. Pol._ 61:537–574. <https://doi.org/10.4202/app.00136.2014> [WP]
- **[Manthi 2017]** Manthi F.K. et al. Gigantic lion, _Panthera leo_, from the Pleistocene of Natodomeri, eastern Africa. _J. Paleontol._ (2017). [Abs; data at <https://doi.org/10.5061/dryad.279n4>]
- **[MacNulty 2014]** MacNulty D.R., Tallian A., Stahler D.R., Smith D.W. Influence of group size on the success of wolves hunting bison. _PLoS ONE_ 9:e112884. <https://doi.org/10.1371/journal.pone.0112884> [FT]
- **[Power & Compion 2009]** Lion predation on elephants in the Savuti, Chobe National Park, Botswana. _African Zoology_ 44:36–44. <https://doi.org/10.3377/004.044.0104> [Abs]
- **[Rayfield 2001]** Cranial design and function in a large theropod dinosaur. _Nature_ 409:1033–1037. <https://doi.org/10.1038/35059070> [Abs]
- **[Reynolds 2010]** Reynolds S.C. Where the wild things were: spatial and temporal distribution of carnivores in the Cradle of Humankind. _J. Taphonomy_ 8:233–257. [WP]
- **[Rizal 2020]** Rizal Y., Westaway K.E. et al. Last appearance of _Homo erectus_ at Ngandong, Java, 117,000–108,000 years ago. _Nature_ 577:381–385. <https://doi.org/10.1038/s41586-019-1863-2> [Abs]
- **[Sakamoto 2022]** Sakamoto M. Estimating bite force in extinct dinosaurs using phylogenetically predicted physiological cross-sectional areas of jaw adductor muscles. _PeerJ_ 10:e13731. <https://doi.org/10.7717/peerj.13731> [FT]
- **[Sanders 2023]** Sanders W.J. _Evolution and Fossil Record of African Proboscidea_. CRC Press, pp. 257–261. <https://doi.org/10.1201/b20016> [WP]
- **[Sellers 2017]** Investigating the running abilities of _Tyrannosaurus rex_ using stress-constrained multibody dynamic analysis. _PeerJ_ 5:e3420. <https://peerj.com/articles/3420/> [MODEL]
- **[Sellers & Manning 2007]** Estimating dinosaur maximum running speeds using evolutionary robotics. _Proc. R. Soc. B_ 274. <https://doi.org/10.1098/rspb.2007.0846>, full text <https://pmc.ncbi.nlm.nih.gov/articles/PMC2279215/> [FT]
- **[Sereno 2022]** Sereno P.C. et al. _Spinosaurus_ is not an aquatic dinosaur. _eLife_ 11:e80092. <https://doi.org/10.7554/eLife.80092> [FT]
- **[Fabbri 2022]** Fabbri M. et al. Subaqueous foraging among carnivorous dinosaurs. _Nature_ 603:852–857. <https://doi.org/10.1038/s41586-022-04528-0> [Abs]
- **[Henderson 2018]** Henderson D.M. A buoyancy, balance and stability challenge to the hypothesis of a semi-aquatic _Spinosaurus_. _PeerJ_ 6:e5409. <https://doi.org/10.7717/peerj.5409> [Abs]
- **[Hone & Holtz 2021]** Hone D.W.E., Holtz T.R. Jr. Evaluating the ecology of _Spinosaurus_: shoreline generalist or aquatic pursuit specialist? _Palaeontologia Electronica_ 24(1):a03. <https://doi.org/10.26879/1110> [FT]
- **[Ibrahim 2014]** Ibrahim N. et al. Semiaquatic adaptations in a giant predatory dinosaur. _Science_ 345:1613–1616. <https://doi.org/10.1126/science.1258750> [Abs]
- **[Ibrahim 2020]** Ibrahim N. et al. Tail-propelled aquatic locomotion in a theropod dinosaur. _Nature_ 581:67–70. <https://doi.org/10.1038/s41586-020-2190-3> [Abs]
- **[Myhrvold 2024]** Myhrvold N.P. et al. Diving dinosaurs? Caveats on the use of bone compactness and pFDA for inferring lifestyle. _PLoS ONE_ 19:e0298957. <https://doi.org/10.1371/journal.pone.0298957> [FT]
- **[Ames 2026]** Ames C., Rowe A.J., Button D.J. Let them fight: using finite element analysis to determine combative evolutionary drivers of ceratopsian (Dinosauria: Ornithischia) horns. _PeerJ_ (2026). <https://doi.org/10.7717/peerj.21728> [Abs, via Crossref]
- **[Erickson & Olson 1996]** Erickson G.M., Olson K.H. Bite marks attributable to _Tyrannosaurus rex_: preliminary description and implications. _J. Vert. Paleontol._ 16(1):175–178. [via WP]
- **[Farke 2009]** Farke A.A., Wolff E.D.S., Tanke D.H. Evidence of combat in _Triceratops_. _PLoS ONE_ 4(1):e4252. <https://doi.org/10.1371/journal.pone.0004252> [FT]
- **[Happ 2008]** Happ J. An analysis of predator–prey behavior in a head-to-head encounter between _Tyrannosaurus rex_ and _Triceratops_. In Larson P., Carpenter K. (eds.), _Tyrannosaurus rex, the Tyrant King_, Indiana University Press, pp. 355–368. [via WP and a search summary]
- **[Mathews 2009]** Mathews J.C., Brusatte S.L., Williams S.A., Henderson M.D. The first _Triceratops_ bonebed and its implications for gregarious behavior. _J. Vert. Paleontol._ 29(1):286–290. <https://doi.org/10.1080/02724634.2009.10010382> [via WP]
- **[Paul & Christiansen 2000]** Paul G.S., Christiansen P. Forelimb posture in neoceratopsian dinosaurs: implications for gait and locomotion. _Paleobiology_ 26:450–465. <https://doi.org/10.1666/0094-8373(2000)026<0450:FPINDI>2.0.CO;2> [Abs, via Crossref]
- **[Slotow 2000]** Slotow R., van Dyk G., Poole J., Page B., Klocke A. Older bull elephants control young males. _Nature_ 408:425–426. <https://doi.org/10.1038/35044191> [via Science News]
- **[Slotow & van Dyk 2001]** Slotow R., van Dyk G. Role of delinquent young "orphan" male elephants in high mortality of white rhinoceros in Pilanesberg National Park, South Africa. _Koedoe_ 44(1). <https://doi.org/10.4102/koedoe.v44i1.188> [Abs]
- **[Boesch 1991]** Boesch C. The effects of leopard predation on grouping patterns in forest chimpanzees. _Behaviour_ 117:220–242. <https://doi.org/10.1163/156853991X00544> [FT, accessed 2026-11-30]
- **[Mattson 2011]** Mattson D., Logan K., Sweanor L. Factors governing risk of cougar attacks on humans. _Human–Wildlife Interactions_ 5(1):135–158. <https://doi.org/10.26077/sey6-hq10> [Abs, accessed 2026-11-30]
- **[Morgan & Carrier 2013]** Morgan M.H., Carrier D.R. Protective buttressing of the human fist and the evolution of hominin hands. _J. Exp. Biol._ 216:236–244. <https://doi.org/10.1242/jeb.075713> [Abs, accessed 2026-11-30]
- **[Walilko 2005]** Walilko T.J., Viano D.C., Bir C.A. Biomechanics of the head for Olympic boxer punches to the face. _Br. J. Sports Med._ 39:710–719. <https://doi.org/10.1136/bjsm.2004.014126> [Abs, accessed 2026-11-30]
- **[Smith 2000]** Smith M.S., Dyson R.J., Hale T., Janaway L. Development of a boxing dynamometer and its punch force discrimination efficacy. _J. Sports Sci._ 18(6):445–450. [Abs]
- **[Snively 2019]** Snively E. et al. Lower rotational inertia and larger leg muscles indicate more rapid turns in tyrannosaurids than in other large theropods. _PeerJ_ 7:e6432. <https://doi.org/10.7717/peerj.6432> [FT]
- **[Stander 1992]** Cooperative hunting in lions: the role of the individual. _Behav. Ecol. Sociobiol._ 29:445–454. <https://doi.org/10.1007/BF00170175> [Abs]
- **[van der Meijden 2023]** Measurement of voluntary bite forces in large carnivores using a semi-automated reward-driven system. _J. Exp. Biol._ 226:jeb245255. <https://doi.org/10.1242/jeb.245255> [WP]
- **[Wilson 2018]** Biomechanics of predator–prey arms race in lion, zebra, cheetah and impala. _Nature_ 554:183–188. <https://doi.org/10.1038/nature25479> [WP]
- **[Wroe 2005]** Bite club: comparative bite force in big biting mammals and the prediction of predatory behaviour in fossil taxa. _Proc. R. Soc. B_ 272:619–625. <https://doi.org/10.1098/rspb.2004.2986>. Individual values quoted here (lion 1,768 N; wild dog ~428 N) come from secondary search snippets **[U]**.
- **Other sources cited only via Wikipedia** (not read): Smuts 1980 (lion mass), Kearns 1937 (grizzly speed), Bates 2009 ("Big Al" mass), Carpenter 2005 (_Stegosaurus_ spike wound), Therrien 2005 (theropod jaw mechanics), Blanco & Mazzetta 2001 (Giganotosaurus speed), Coria & Currie 2002 (Giganotosaurus braincase), Ostrom 1976, Brinkman 1998, Campione 2014, Roach & Brinkman 2007, Li 2007 (Deinonychus). The Wikipedia pages below give their full citations.
- **_Utahraptor_, cited only via Wikipedia** (not read, 2026-11-05): Kirkland, Gaston & Burge 1993 (description, "under 500 kg", speed like the iguanodonts), Molina-Pérez & Larramendi 2019 (280 kg), Zanno & Makovicky 2013 (290 kg), Pintore et al. 2024 (391, 481 and 777 kg for three specimens), Joeckel et al. 2019 (Yellow Cat Member 139–135 Ma), Holtz (130–125 Ma), Paul (ambush hunter) and the Utahraptor block (at least seven individuals), via [WP: Utahraptor] (accessed 2026-11-05). Li 2007 (parallel trackways) and Roach & Brinkman 2007 (mobbing) as in research/SPECIES.md §5.15.
- **Scandinavian wolf chase study** (SLU): "Wolf predation on moose and roe deer: chase distances and outcome". <https://research.slu.se/en/publications/wolf-predation-on-moose-and-roe-deer-chase-distances-and-outcome-> [Abs; units not verified]

**Wikipedia pages** (secondary, accessed 2026-10-19)

- [WP: Lion] <https://en.wikipedia.org/wiki/Lion>
- [WP: Wolf] <https://en.wikipedia.org/wiki/Wolf>
- [WP: Spotted hyena] <https://en.wikipedia.org/wiki/Spotted_hyena>
- [WP: African wild dog] <https://en.wikipedia.org/wiki/African_wild_dog>
- [WP: Brown bear] <https://en.wikipedia.org/wiki/Brown_bear>
- [WP: Grizzly bear] <https://en.wikipedia.org/wiki/Grizzly_bear>
- [WP: Polar bear] <https://en.wikipedia.org/wiki/Polar_bear>
- [WP: Hippopotamus] <https://en.wikipedia.org/wiki/Hippopotamus> (accessed 2026-11-04)
- [ADW] Animal Diversity Web, _Hippopotamus amphibius_ <https://animaldiversity.org/accounts/Hippopotamus_amphibius/> (accessed 2026-11-04)
- [WP: White rhinoceros] <https://en.wikipedia.org/wiki/White_rhinoceros> (revision 1379845975, accessed 2026-11-05)
- [ADW: Ceratotherium simum] Animal Diversity Web <https://animaldiversity.org/accounts/Ceratotherium_simum/> (accessed 2026-11-05)
- [SDZWA] San Diego Zoo Wildlife Alliance Library, white rhinoceros fact sheet <https://ielc.libguides.com/sdzg/factsheets/whiterhino> (accessed 2026-11-05)
- [WP: Nile crocodile] <https://en.wikipedia.org/wiki/Nile_crocodile>
- [WP: African bush elephant] <https://en.wikipedia.org/wiki/African_bush_elephant>
- [WP: African buffalo] <https://en.wikipedia.org/wiki/African_buffalo>
- [WP: Komodo dragon] <https://en.wikipedia.org/wiki/Komodo_dragon>
- [WP: Deinonychus] <https://en.wikipedia.org/wiki/Deinonychus>
- [WP: Velociraptor] <https://en.wikipedia.org/wiki/Velociraptor>
- [WP: Utahraptor] <https://en.wikipedia.org/wiki/Utahraptor>
- [WP: Dakotaraptor] <https://en.wikipedia.org/wiki/Dakotaraptor>
- [WP: Spinosaurus] <https://en.wikipedia.org/wiki/Spinosaurus> (revision 1383593376, accessed 2026-11-05)
- [WP: Triceratops] <https://en.wikipedia.org/wiki/Triceratops> (revision 1383251293, accessed 2026-11-05)
- [WP: Giganotosaurus] <https://en.wikipedia.org/wiki/Giganotosaurus>
- [WP: Allosaurus] <https://en.wikipedia.org/wiki/Allosaurus>
- [WP: Tiger] <https://en.wikipedia.org/wiki/Tiger>
- [WP: Bite force quotient] <https://en.wikipedia.org/wiki/Bite_force_quotient>
- [WP: Woolly mammoth] <https://en.wikipedia.org/wiki/Woolly_mammoth> (accessed 2026-10-20)
- [WP: Homo erectus] <https://en.wikipedia.org/wiki/Homo_erectus> (accessed 2026-10-20)
- [WP: Turkana Boy] <https://en.wikipedia.org/wiki/Turkana_Boy> (accessed 2026-10-20)
- [WP: Panthera tigris soloensis] <https://en.wikipedia.org/wiki/Panthera_tigris_soloensis> (accessed 2026-10-20)
- [WP: Endurance running hypothesis] <https://en.wikipedia.org/wiki/Endurance_running_hypothesis> (accessed 2026-10-20)
- **Bite force of modern adults** (not the model's weapon): PubMed 8322012 (1993; molar means 847 N men, 597 N women) and _Acta Odontologica Scandinavica_ (1995; 909 N, 777 N), both via search summaries [Abs].

**Policy**

- **[Google Publisher Policies]** <https://support.google.com/publisherpolicies/answer/10502938> [Abs]

## 11. Free-model traits (#50)

The free model ([design](design/FREE-MATCHUPS.md), [ADR-0007](adr/0007-symmetric-sides.md)) lets any species stand on either side, so every species needs one full set of individual traits. Source of truth: `src/sim/free/species.ts` and `src/sim/free/traits.ts`. Nothing in this section changes the legacy registry or any v1/v2 result: the legacy engine never reads these modules (`tests/free-species.test.ts`).

### 11.1 Mapping and flags

- **Mapped traits are read, not copied.** Every trait a legacy role already had comes from that role's preset at run time: heavy `mass`, `bodyRadius`, `turnRate`, `speed` → `sprintSpeed`, `bite*` → `strike*`, `shakeRate`; pack `mass`, `sprintSpeed`, `cruiseSpeed`, `sprintEndurance`, `recoveryTime`, `latchChance`, `latchEndurance`, `dps` → `latchDps`, `bleed`, `morale`, `moraleLoss`, and the constant `radius` → a fixed `bodyRadius` triangle. Their evidence tags carry over. The constants `hide` and `intimidation` carry over for former heavies and are 1 for former pack species.
- **_Homo erectus_** merges its two presets: body (`bodyRadius`), `turnRate`, strike and shake-off from the heavy row; running, stamina, grip (latch), bleed and morale from the pack row. Mass is identical in both. `sprintSpeed` uses the pack row (6–9 m/s, a sprint with stamina) rather than the heavy `speed` (a speed held over a whole fight).
- **`era` and `adSafe`** are read from the legacy entry too. The two _Homo erectus_ entries share one era, and the species is ad-safe only when both entries are. Free mode groups its species pickers by `era` (extant or extinct); `freeMatchupAdSafe(config)` is true only when the species on both sides are ad-safe ([ADSENSE.md §6](ADSENSE.md#6-per-matchup-ad-safety)).
- **`social`** (pack buff in groups, design §2.3): lion, gray wolf, spotted hyena, _Homo erectus_, the raptor pack (_Utahraptor_). Not social: _T. rex_, elephant, buffalo, brown bear, woolly mammoth, tiger, polar bear, hippopotamus, white rhinoceros, _Spinosaurus_, _Triceratops_ (§4.16: herding not supported). Herd defence by elephants, buffalo and mammoths is a separate issue (#72).
- **`canLatch`** (design §4.2): tiger, lion, wolf, hyena, _Homo erectus_, the raptor pack. The others fight with strikes only.
- **Inactive traits** (latch traits of a species that cannot latch, pack-buff traits of a non-social species) hold neutral values (0, or 1 s for `latchEndurance`) with no evidence tag. They only keep the design matrix layout independent of the species.
- **Bounds** are shared by all species in the free model (`TRAIT_BOUNDS`): the union of the legacy heavy and pack bounds, with strike reach widened down to 0.3 m. The legacy per-species bounds stay as they are for the legacy engine.

### 11.2 New traits of former heavies

Former heavies never ran out of stamina, never fled and caused no bleeding. All new values are **S** except where marked.

| Species        | `cruiseSpeed` (m/s)     | `sprintEndurance` (s) | `recoveryTime` (s) | `bleed` (1/s)         | `morale`          | `moraleLoss`      |
| -------------- | ----------------------- | --------------------- | ------------------ | --------------------- | ----------------- | ----------------- |
| _T. rex_       | 0.8 / 1.28 / 1.64 **L** | 20 / 60 / 180         | 60 / 120 / 300     | 0.002 / 0.004 / 0.008 | 0.7 / 0.85 / 0.95 | 0.02 / 0.05 / 0.1 |
| Elephant       | 1 / 1.3 / 2             | 20 / 60 / 180         | 60 / 120 / 300     | 0 / 0.001 / 0.003     | 0.65 / 0.8 / 0.95 | 0.02 / 0.05 / 0.1 |
| Buffalo        | 0.8 / 1.2 / 2           | 30 / 60 / 180         | 45 / 90 / 180      | 0.001 / 0.002 / 0.005 | 0.6 / 0.75 / 0.9  | 0.02 / 0.05 / 0.1 |
| Brown bear     | 0.6 / 1.2 / 1.8         | 20 / 45 / 120         | 45 / 90 / 180      | 0.001 / 0.003 / 0.006 | 0.55 / 0.75 / 0.9 | 0.02 / 0.05 / 0.1 |
| Woolly mammoth | 1 / 1.3 / 2 **D**       | 20 / 60 / 180         | 60 / 120 / 300     | 0 / 0.001 / 0.003     | 0.65 / 0.8 / 0.95 | 0.02 / 0.05 / 0.1 |

Rationale:

- **`cruiseSpeed`.** _T. rex_: preferred walking speed 1.28 m/s, range 0.80–1.64 m/s, from tail natural frequency [van Bijlert 2021, MODEL] (**L**). Elephant: a generic elephant preferred walking speed of about 1.26 m/s and a change to a bouncier gait in African elephants at about 2.0 m/s (Ren & Hutchinson, quoted by a 2025 paper; not read) bracket the range; Hutchinson 2006 recorded walking from 0.40 m/s [Abs] (**S**). Mammoth: elephant analogue, as its `speed` row (**D**). Brown bear: collared Yellowstone grizzlies travel at about 0.6 m/s on average, and the energetically optimal speed measured on a treadmill is about 1.17 m/s (4.2 km/h) (Washington State University study, press summaries; not read) (**S**). Buffalo: no measurement; ordinary bovid walking speeds (**S**).
- **`sprintEndurance`, `recoveryTime`.** No data for a sustained fight; large animals tire and recover more slowly than the carnivores (8–150 s, 30–180 s). Wide ranges on purpose.
- **`bleed`.** The coefficient for wounds **this species inflicts** (design §4.3). Deep bites (_T. rex_) at the top of the legacy pack range (0–0.008); claws (bear) as the wolf; horn punctures (buffalo) as the tiger; blunt tusk and trample blows (elephant, mammoth) lowest.
- **`morale`.** High, so large animals flee mainly when badly wounded (owner decision D5). Adult elephants mob lions and are "considered invulnerable to predation" [WP: African bush elephant]; buffalo drive off or kill lions [WP: African buffalo]; bears dominate wolves at carcasses [WP: Brown bear]. No measurement exists; **S**.
- **`moraleLoss`.** Used only by social species (pack-buff contagion, design §5.2); none of these species is social, so the value is a placeholder kept for completeness.

### 11.3 New traits of former pack species

Former pack animals had no heading, no strike and could not be ridden. All values are **S** except strike force.

| Species       | `turnRate` (deg/s) | `strikeForce` (kN)      | `strikeLethality` (HP/kN) | `strikeInterval` (s) | `strikeReach` (m) | `strikeArc` (deg) | `strikeAccuracy`  | `shakeRate` (1/s) |
| ------------- | ------------------ | ----------------------- | ------------------------- | -------------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| Tiger         | 90 / 180 / 300     | 1.2 / 1.35 / 1.5 **D**  | 4 / 8 / 12                | 1 / 1.5 / 2.5        | 1.1 / 1.4 / 1.7   | 30 / 45 / 70      | 0.3 / 0.45 / 0.6  | 0.1 / 0.25 / 0.5  |
| Lion          | 90 / 180 / 300     | 1.2 / 1.6 / 1.8 **D**   | 4 / 8 / 12                | 1 / 1.5 / 2.5        | 1.1 / 1.4 / 1.7   | 30 / 45 / 70      | 0.3 / 0.45 / 0.6  | 0.1 / 0.25 / 0.5  |
| Gray wolf     | 120 / 240 / 360    | 0.4 / 0.55 / 0.75 **D** | 4 / 8 / 12                | 1 / 1.5 / 2.5        | 0.7 / 0.9 / 1.1   | 25 / 40 / 60      | 0.25 / 0.4 / 0.55 | 0.15 / 0.3 / 0.6  |
| Spotted hyena | 120 / 240 / 360    | 0.57 / 0.9 / 1.5 **D**  | 4 / 8 / 12                | 1 / 1.5 / 2.5        | 0.8 / 1 / 1.2     | 25 / 40 / 60      | 0.25 / 0.4 / 0.55 | 0.15 / 0.3 / 0.6  |

Rationale:

- **`strikeForce`** is the bite force that each species' `pack.dps` row is already built on (§3.2 items 3–4; **D**): tiger 1.2–1.5 kN [MODEL]; lion 1.2–1.8 kN, lioness measured 1,594 N [van der Meijden 2023]; wolf 0.4–0.75 kN from BFQ 136 (§3.2 item 3); hyena 566 N canine and 986 N carnassial estimated for 63 kg [Christiansen & Wroe 2007], with the upper end below the 4,500 N captive maximum [Erickson 2012].
- **`strikeLethality`, `strikeInterval`** reuse the assumptions behind `pack.dps` (§3.2 item 4): 4–12 HP/kN per bite, one bite or claw strike every 1–2 s, with the upper tail widened to 2.5 s for a fight without a hold. At the modes a lion's strike costs another 150 kg lion about 13 HP (9 %), so a hold (`latchDps` 7 HP/s) remains the stronger attack, as intended.
- **`strikeReach`** is measured from the attacker's centre, like the heavy bite: body radius plus head and forelimb (0.5–0.9 m beyond the 0.5–0.8 m radius). **`strikeArc`** is a frontal lunge, narrower than a bear's or a hominin's two-armed sweep (45–100°).
- **`turnRate`.** Quadruped carnivores pivot within about a second; canids and hyenas turn tighter than the big cats. No measurement in a fight.
- **`strikeAccuracy`.** Against a moving, fighting animal; between the bear (0.3–0.65) and _T. rex_ (0.3–0.7) at the top and _H. erectus_ (0.15–0.4) at the bottom.
- **`shakeRate`.** Throwing off a rider of similar or smaller size: big cats as the brown bear (0.1–0.5), the smaller, lighter canids and hyenas slightly higher. Only matters when a much smaller latcher rides them (`R_latch`, design §4.2).

### 11.4 Pack-buff traits

The values of design §5.3, all **S**, sampled per run and never per animal. Non-social species carry neutral values.

| Species        | `cohesionRadius` (m) | `groupLatchGain` (×/rider) | `focusBonus` (m) | `moraleSupport` (`k_c`) | `routShock`      | `reliefStamina` |
| -------------- | -------------------- | -------------------------- | ---------------- | ----------------------- | ---------------- | --------------- |
| Lion           | 30 / 60 / 100        | 0.1 / 0.25 / 0.4           | 0 / 20 / 40      | 0 / 0.05 / 0.1          | 0 / 0.05 / 0.1   | 0.2 / 0.3 / 0.5 |
| Gray wolf      | 30 / 60 / 120        | 0.1 / 0.3 / 0.5            | 0 / 20 / 40      | 0 / 0.05 / 0.1          | 0 / 0.05 / 0.1   | 0.2 / 0.3 / 0.5 |
| Spotted hyena  | 30 / 60 / 120        | 0.1 / 0.3 / 0.5            | 0 / 20 / 40      | 0 / 0.06 / 0.1          | 0 / 0.05 / 0.1   | 0.2 / 0.3 / 0.5 |
| _Homo erectus_ | 15 / 30 / 60         | 0 / 0.15 / 0.3             | 0 / 15 / 30      | 0 / 0.04 / 0.08         | 0 / 0.05 / 0.1   | 0.2 / 0.3 / 0.5 |
| _Utahraptor_   | 30 / 60 / 100        | 0 / 0.12 / 0.25            | 0 / 10 / 20      | 0 / 0.025 / 0.05        | 0 / 0.025 / 0.05 | 0.2 / 0.3 / 0.5 |

Sources and the calibration guard are in design §2.3 and §5: [Stander 1992], [Packer 1990], [McComb 1994], [MacNulty 2012], [MacNulty 2014], [Cassidy 2015], [Benson-Amram 2011], [Lehmann 2017], [Hatala 2016]. The full citations are in the design's §10.

The _Utahraptor_ row is not taken from a pack study: whether dromaeosaurids hunted together is debated (§4.13). Each cooperation effect (`groupLatchGain`, `focusBonus`, `moraleSupport`, `routShock`) runs from 0, a loose group with no cooperation, to the lion's mode, a lion-like pack, with the mode at half the lion's mode (rounded down to the input step). `cohesionRadius` and `reliefStamina` are the lion's. Every value is **S**; the sensitivity of each is measured in [research/CALIBRATION.md §15](research/CALIBRATION.md#15-raptor-pack-188).

### 11.5 Species without a legacy entry

Every species above except the polar bear, the hippo, the raptor pack, the white rhino, _Spinosaurus_ and _Triceratops_ has a legacy entry, and its free entry reads from it (§11.1). The polar bear (§4.11, #184) is the first species built the way this section describes, the hippo (§4.12, #186) the second, the raptor pack (§4.13, #188) the first social one, with latch and pack-buff rows, the white rhino (§4.14, #187) the fourth, _Spinosaurus_ (§4.15, #185) the fifth and _Triceratops_ (§4.16, #189) the sixth. A species added after the free model, such as the batches of the [1.0 renewal](design/RENEWAL-1.0.md#5-new-animals-roadmap), joins the free model alone. The legacy registry, the classic engine and every classic link stay as they are.

- **Registry.** Append the id to `FREE_SPECIES_IDS` (append-only, never renamed) and build its entry with the standalone constructor `defineFreeSpecies(id, sheet)` in `src/sim/free/species.ts`. The sheet (`FreeSpeciesSheet`) holds everything the free model reads: `era`, `adSafe`, `social`, `canLatch`, the constants `hide` and `intimidation`, one preset row `[min, mode, max, evidence]` per individual trait, and the six pack-buff rows of a social species (`buff: null` otherwise). Latch rows are given only when the species can latch. Inactive traits get the neutral values of §11.1. The constructor throws when the rows do not match the flags.
- **Flight traits.** From model 2 every species needs its three flight rows in `MV2` (`SPECIES_REVISIONS[2]`, §11.6). The map is typed by `FreeSpeciesId`, so the typecheck fails until they are added; source them like any other row.
- **Same as a derived entry.** `tests/free-species.test.ts` rebuilds every current entry from its own sheet with the constructor and checks that the result equals the registry entry, so a standalone species reaches the engine in exactly the form a derived one does.
- **Names and counters.** `speciesName`, `speciesShort`, `teamLabel` and `speciesCounter` in `src/ui/i18n.ts` take an id of either registry (`AnySpeciesId`). The typecheck therefore fails until both dictionaries (`src/i18n/ko.ts`, `en.ts`) have `species.<id>`, `species.<id>.one` and `species.<id>.other`. The Korean counter is `마리` unless `KO_COUNTERS` names another one (§9).
- **Text-share symbol.** `SPECIES_EMOJI` in `src/share/result-text.ts` is keyed by free species id. A species without an entry falls back to 🔷 for side A and 🔶 for side B ([SHARING.md](SHARING.md)). The side decides, not the species' classic role: `tests/free-result.test.ts` puts the mammoth, a classic heavy, on side B and expects 🔶.
- **Tests with fixed lists.** Some registry tests compare the roster with hard-coded lists. The PR that adds the first free-only species (the polar bear, #184) updated the first; each later species checks the rest:
  - `tests/free-species.test.ts`, "lists every legacy species once, then the free-only species": always. It checks that every legacy id is a free id and compares the remaining ids with `FREE_ONLY`; "only appends ids" compares the head of the roster with `SHIPPED_IDS`. Append the new id to both lists.
  - `tests/free-species.test.ts`, the `SOCIAL` and `LATCHERS` lists ("marks the social group hunters and the latching species"): when the species is social or can latch.
  - `tests/free-species.test.ts`, "keeps the extinct group of the species pickers": when its `era` is a range.
  - `tests/result-share.test.ts`, "keys the text-share symbols by free species id": the fallback list (`mammoth`, `homoErectus`), when the species has no `SPECIES_EMOJI` entry.
  - `tests/species-ui.test.ts`, "names and counts every free species in both languages": the expected Korean counter, when `KO_COUNTERS` names one for the species.
  - `tests/free-species.test.ts`, "marks every pairing ad-safe, mirror matchups included": when `adSafe` is false, which no species is today ([ADSENSE.md §6](ADSENSE.md#6-per-matchup-ad-safety)).

  The era and ad-safety test ("carries the era and adSafe flag of its legacy entries") runs only for species with a legacy entry and needs no change.

### 11.6 Flight traits (model 2, #169)

From free model version 2 (`mv` 2, with the deterministic math of #197) every species carries three flight traits, so flight follows each species' recorded behaviour rather than one global rule (owner decision on #169, 2026-11-02). They are species constants, like `hide`: not sampled, not in links, not in the design matrix. The engine reads the mode; the range is the sensitivity range, swept in [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197). Under model 1 a species has no flight traits (`flight` is null) and every model 1 result is unchanged. Source of truth: `SPECIES_REVISIONS[2]` in `src/sim/free/species.ts`, read through `freeSpeciesAt(id, mv)`. Full research, sources and the rows kept: [research/SPECIES.md §14](research/SPECIES.md#14-flight-traits-for-model-2-169).

**They act only in the `realistic` flight mode** (owner decision 2026-11-16, [MODEL.md §3.8](MODEL.md#38-morale-and-rout)). Under model 2 the thresholds below made every predator group flee a much larger animal (tigers against one _T. rex_ never win up to 50, lions and raptors never beat a _T. rex_, an elephant, a hippo or a rhino, and the flagship 10 _T. rex_ v 100 tigers preset ended in 27 s with 86 tigers fled), which removed the site's what-if question. So each match has a flight mode: `allIn` ("Fight to the end", the default, every Simple preset and the cold Simple page) leaves these traits inactive, and an animal flees only on wounds and fallen allies as in model 1; `realistic` (Advanced only) applies them as described here. The polar bear's model 2 behaviour rows (§4.11) apply in both modes. The rows are unchanged; calibration under both modes: [research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197).

- **`threatRatio`** (×): an active enemy at least this many times the agent's own mass outmatches it.
- **`threatTime`** (s): within an outmatching enemy's strike reach (+ the agent's body radius + the 4 m `dangerMargin`), or riding it, an agent's morale falls linearly from its starting value to the rout threshold over this time, on top of wound losses. Only with morale on.
- **`soloShock`** (morale per ally): a member of a non-social species loses it for each ally incapacitated within 40 m (`moraleRadius`) in a tick, at most 3 (`contagionDeathCap`). Social species carry 0 (inactive): their shock is the pack buff's contagion (§11.4).

| Species        | `threatRatio` (×) | Basis | `threatTime` (s) | `soloShock`     | Main source                                                   |
| -------------- | ----------------- | :---: | ---------------- | --------------- | ------------------------------------------------------------- |
| _T. rex_       | 1.5 / 2 / 4       | **S** | 20 / 60 / 180    | 0 / 0.04 / 0.08 | No data; living carnivores' 2× rule [Owen-Smith & Mills 2008] |
| Elephant       | 1.2 / 1.5 / 3     | **S** | 20 / 60 / 180    | 0 / 0.04 / 0.08 | Dominant at waterholes [Valeix 2007]; mobs lions              |
| Buffalo        | 1.2 / 1.5 / 3     | **S** | 15 / 45 / 120    | 0 / 0.04 / 0.08 | Drives off lions; yields to elephants [Valeix 2007]           |
| Brown bear     | 1.5 / 2 / 4       | **S** | 10 / 30 / 90     | 0 / 0.04 / 0.08 | 2× rule; dominant over wolves and polar bears [Miller 2015]   |
| Woolly mammoth | 1.2 / 1.5 / 3     | **S** | 20 / 60 / 180    | 0 / 0.04 / 0.08 | Elephant analogue                                             |
| _H. erectus_   | 1.5 / 2 / 4       | **S** | 5 / 20 / 60      | – (social)      | No data; 2× rule as a stand-in                                |
| Tiger          | 1.4 / 2 / 10      |   D   | 5 / 15 / 60      | 0 / 0.04 / 0.08 | Preferred prey 60–250 kg [Hayward 2012]; 2× rule              |
| Lion           | 3.7 / 6.7 / 10    |   D   | 10 / 30 / 90     | – (social)      | Preferred prey 190–550 kg [Hayward & Kerley 2005]; ~1 t line  |
| Gray wolf      | 6 / 15 / 25       | **S** | 5 / 20 / 60      | – (social)      | Packs hunt bison with 9–13 wolves [MacNulty 2014]             |
| Spotted hyena  | 1.9 / 3.3 / 10    |   D   | 5 / 20 / 60      | – (social)      | Preferred prey 56–182 kg, buffalo avoided [Hayward 2006]      |
| Polar bear     | 1.5 / 2 / 3       | **S** | 5 / 10 / 30      | 0 / 0.04 / 0.08 | Avoids adult walruses; yields to grizzlies [Miller 2015]      |
| Hippopotamus   | 1.5 / 2 / 4       | **S** | 20 / 60 / 180    | 0 / 0.04 / 0.08 | Aggressive; adults rarely preyed upon                         |
| _Utahraptor_   | 2 / 3 / 4         | **S** | 10 / 30 / 90     | – (social)      | No data; between the solitary rule and the lion               |
| White rhino    | 1 / 1.25 / 2      | **S** | 5 / 20 / 60      | 0 / 0.04 / 0.08 | "Relatively unaggressive"; killed by young bull elephants     |
| _Spinosaurus_  | 1 / 1.5 / 2       | **S** | 10 / 30 / 90     | 0 / 0.04 / 0.08 | No data; a fish specialist                                    |
| _Triceratops_  | 1.2 / 1.5 / 3     | **S** | 15 / 45 / 120    | 0 / 0.04 / 0.08 | No data; horned-herbivore analogue (buffalo)                  |

**D** rows divide the bounds of a cited preferred-prey range (or the ~1,000 kg megaherbivore line of [Owen-Smith & Mills 2008]) by the species' mass mode. No study measures a disengage time or a morale loss, so every `threatTime` and `soloShock` is **S**, and the docs say so; `soloShock` is one shared row, half the classic tiger's `moraleLoss` mode at its mode.

Model 2 also replaces three of the polar bear's behaviour rows (§4.11). Every other trait row and constant is the same in both models (`tests/free-flight.test.ts`).

### 11.7 Herd traits (model 5, #72)

From free model version 5 the elephant, the African buffalo and the woolly mammoth carry herd traits, and in a group of two or more they get herd defence: H2 rescue and H3 numbers-based morale ([MODEL.md §3.11](MODEL.md#311-hominin-hit-morale-and-herd-defence-free-model-5), design [HERD-DEFENSE.md](design/HERD-DEFENSE.md)). Owner decision 2026-11-20 (O1): white rhino, hippo and _Triceratops_ get none, and the mammoth's rows are labelled "inferred from elephants". `herd` and `social` are exclusive. Like the flight traits they are species constants: not sampled, not in links, not in the design matrix; the engine reads the mode, and the range is the sensitivity range.

| Trait                       | Unit | Elephant       | Buffalo        | Woolly mammoth (inferred) | Basis | Rule                                                                 |
| --------------------------- | ---- | -------------- | -------------- | ------------------------- | :---: | -------------------------------------------------------------------- |
| `herdRadius` (`R_herd`)     | m    | 20 / 30 / 50   | 20 / 30 / 50   | 20 / 30 / 50              | **S** | Herded while a non-routed herd-mate is within it (+ 2 s grace)       |
| `rescueRadius` (`R_rescue`) | m    | 25 / 40 / 60   | 25 / 40 / 60   | 25 / 40 / 60              | **S** | H2: retarget to the nearest rider on a herd-mate within it           |
| `herdSupport` (`k_h`)       | 0–1  | 0 / 0.05 / 0.1 | 0 / 0.05 / 0.1 | 0 / 0.05 / 0.1            | **S** | H3: `clamp(k_h × ln((a + 1) / (e + 1)), ±0.1)` on the rout threshold |

**Evidence** ([HERD-DEFENSE.md §2](design/HERD-DEFENSE.md#2-field-evidence-per-species)): elephant families bunch and move toward the matriarch on lion roars, more strongly for three lions than for one [McComb 2011, FT]; buffalo in mixed herds die to lions far less often than males in bachelor groups [Hay 2008, Abs], and breeding herds grew once lions returned [Tambling 2012, Abs]; buffalo rescues are anecdotal. The mammoth has no direct record and borrows the elephant's rows [Pečnerová 2017, Abs]. No study measures a bunching distance or a rescue range in metres, so every row is **S**. The design's H1 (close ranks, `leash`) is not shipped (O8). The full citations are in the design's §9.

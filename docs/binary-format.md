# AEP バイナリフォーマット仕様

パーサー実装 (`src/rifx/`, `src/chunks/`, `src/build/`) から判明した構造を記す。

---

## 1. ファイル全体構造

AEP ファイルは RIFX (Big-Endian RIFF) コンテナである。

```
[0..3]   FourCC "RIFX"
[4..7]   u32 BE  totalLength   (以降のペイロード全体のバイト数)
[8..11]  FourCC "Egg!"         (AEP フォーマット識別子)
[12..]   チャンク列            (totalLength - 4 バイト)
[末尾]   XMP メタデータ        (RIFX ペイロード終端以降、UTF-8 テキスト、省略可)
```

---

## 2. チャンク共通フォーマット

全チャンクは以下のヘッダを持つ。

```
[0..3]  FourCC   チャンク識別子
[4..7]  u32 BE   bodyLength
[8..]   body     (bodyLength バイト)
[padding]        length が奇数の場合は 1 バイトのパディング
```

### コンテナチャンク (LIST / Fold)

FourCC が `LIST` または `Fold` のチャンクはネストされた子チャンクを持つ。

```
[0..3]  "LIST" or "Fold"
[4..7]  u32 BE  bodyLength
[8..11] FourCC  listType       (コンテナの種別識別子)
[12..]  子チャンク列           (bodyLength - 4 バイト)
```

---

## 3. チャンク階層ツリー

```
RIFX "Egg!"
├── head                     プロジェクト (AE バージョン・ファイルリビジョン)
├── nnhd                     プロジェクト設定 (式エンジン)
├── Fold "Fold"              ルートフォルダ
│   └── Item* (LIST|Fold "Item")    各アイテム
│       ├── idta             アイテム種別 / ID / ラベル
│       ├── Utf8             アイテム名
│       │
│       │─ [コンポジションの場合]
│       ├── cdta             コンポ設定
│       ├── cdrp             ドロップフレームフラグ (1 バイト)
│       └── Layr* (LIST|Fold "Layr")   各レイヤー
│           ├── ldta         レイヤー設定
│           ├── Utf8         レイヤー名オーバーライド
│           ├── tdgp (LIST|Fold "tdgp")   プロパティ木
│           │   ├── tdmn    マッチネーム (null 終端文字列)
│           │   ├── tdb4    プロパティ記述子
│           │   ├── cdat    静的値 (f64 配列)
│           │   ├── Utf8    式テキスト
│           │   ├── list (LIST "list")   キーフレームリスト
│           │   │   ├── lhd3  キーフレームヘッダ
│           │   │   └── ldat  キーフレームデータ
│           │   └── tdbs (LIST "tdbs")   分離次元プロパティ
│           │       └── (tdb4 / cdat / list と同構造)
│           └── tdbs (LIST "tdbs")   親レイヤー参照
│               └── (ADBE Layer Parent プロパティ)
│
│       │─ [エフェクトは tdgp 内の ADBE Effect Parade グループ]
│       └── tdgp "ADBE Effect Parade"
│           └── tdgp (LIST "tdgp")
│               ├── tdmn    エフェクト matchName
│               └── sspc (LIST|Fold "sspc")
│                   ├── fnam   表示名 (Utf8 プレフィックス形式)
│                   └── tdgp (LIST "tdgp")   パラメータ値
│                       ├── tdsb   エフェクト有効状態
│                       ├── tdmn   パラメータ matchName
│                       └── tdbs (LIST "tdbs")
│                           ├── tdb4
│                           ├── cdat
│                           └── tdsn   パラメータ表示名 (Utf8 プレフィックス形式)
│
│       │─ [フッテージの場合]
│       ├── sspc             ソースプロパティ (サイズ・長さ・フレームレート等)
│       ├── opti             フッテージ種別 (ソリッド / プレースホルダ)
│       └── alas             ファイルパス (プレーンテキストまたは JSON)
│
│       │─ [フォルダの場合]
│       └── Sfdr (LIST|Fold "Sfdr")   サブフォルダ内容
│           └── Item* ...             (再帰)
│
└── LRdr (LIST|Fold "LRdr")  レンダーキュー
    └── [list + LItm のペアを繰り返し]
        ├── list (LIST "list")
        │   └── ldat         レンダーキューアイテム (compId at offset 8)
        └── LItm (LIST "LItm")
            └── LOm* (LIST "LOm ")   出力モジュール
                ├── Utf8[0]  (空 / 予約)
                ├── Utf8[1]  出力モジュール名
                ├── Utf8[2]  出力ファイルテンプレート
                ├── Als2 (LIST "Als2")   出力フォルダパス
                │   └── alas   JSON: { "fullpath": "..." }
                └── Roou     フォーマット FourCC (4 バイト)
```

---

## 4. チャンク詳細

全フィールドはビッグエンディアン。オフセットはチャンク body 先頭からの相対値。

---

### 4.1 `head` — プロジェクトヘッダ

最小サイズ: 20 バイト

| offset | 型       | 説明         |
| ------ | -------- | ------------ |
| 0      | skip(4)  | 不明         |
| 4      | u32      | versionBits  |
| 8      | skip(10) | 不明         |
| 18     | u16      | fileRevision |

**versionBits のビット割り当て:**

| ビット範囲 | マスク          | フィールド     |
| ---------- | --------------- | -------------- |
| [30:26]    | `>>> 26 & 0x1F` | majorA (5 bit) |
| [21:19]    | `>>> 19 & 0x07` | majorB (3 bit) |
| [18:15]    | `>>> 15 & 0x0F` | minor  (4 bit) |
| [14:11]    | `>>> 11 & 0x0F` | patch  (4 bit) |

AE バージョン文字列: `${majorA * 8 + majorB}.${minor}.${patch}`

---

### 4.2 `idta` — アイテムデータ

最小サイズ: 59 バイト

| offset | 型       | 説明                                               |
| ------ | -------- | -------------------------------------------------- |
| 0      | u16      | itemType: `1`=Folder, `4`=Composition, `7`=Footage |
| 2      | skip(14) | 不明                                               |
| 16     | u32      | id                                                 |
| 20     | skip(38) | 不明                                               |
| 58     | u8       | label                                              |

---

### 4.3 `cdta` — コンポジションデータ

最小サイズ: 180 バイト

| offset | 型  | 説明                                                     |
| ------ | --- | -------------------------------------------------------- |
| 5      | u16 | timeScaleInteger                                         |
| 7      | u8  | timeScaleFractional                                      |
| 44     | u32 | durationDividend                                         |
| 48     | u32 | durationDivisor                                          |
| 52     | u8  | bgR                                                      |
| 53     | u8  | bgG                                                      |
| 54     | u8  | bgB                                                      |
| 139    | u8  | flagByte2                                                |
| 140    | u16 | width                                                    |
| 142    | u16 | height                                                   |
| 144    | u32 | pixelRatioW                                              |
| 148    | u32 | pixelRatioH                                              |
| 156    | u16 | frameRateInteger                                         |
| 158    | u16 | frameRateFractional                                      |
| 164    | s32 | displayStartTimeDividend                                 |
| 168    | u32 | displayStartTimeDivisor                                  |
| 174    | u16 | shutterAngle                                             |
| 180    | s32 | shutterPhase *(optional, length ≥ 184)*                  |
| 196    | s32 | motionBlurAdaptiveSampleLimit *(optional, length ≥ 200)* |
| 200    | s32 | motionBlurSamplesPerFrame *(optional, length ≥ 204)*     |

**演算規則:**

```
timeScale   = timeScaleInteger + timeScaleFractional / 256.0
duration    = durationDividend / durationDivisor   [秒]
frameRate   = frameRateInteger + frameRateFractional / 65536.0
pixelAspect = pixelRatioW / pixelRatioH
displayStartTime = displayStartTimeDividend / displayStartTimeDivisor [秒]
```

**flagByte2 (offset 139) ビット:**

| ビット | マスク | フィールド    |
| ------ | ------ | ------------- |
| 4      | `0x10` | frameBlending |
| 3      | `0x08` | motionBlur    |

---

### 4.4 `cdrp` — ドロップフレームフラグ

body 先頭 1 バイトが非ゼロのとき dropFrame = true。

---

### 4.5 `ldta` — レイヤーデータ

最小サイズ: 64 バイト

| offset | 型       | 説明                               |
| ------ | -------- | ---------------------------------- |
| 0      | u32      | layerId                            |
| 4      | u16      | quality                            |
| 6      | skip(2)  | 不明                               |
| 8      | s32      | stretchDividend                    |
| 12     | s32      | startTimeDividend                  |
| 16     | u32      | startTimeDivisor                   |
| 20     | s32      | inPointDividend                    |
| 24     | u32      | inPointDivisor                     |
| 28     | s32      | outPointDividend                   |
| 32     | u32      | outPointDivisor                    |
| 36     | skip(1)  | 不明                               |
| 37     | u8       | flagByte1                          |
| 38     | u8       | flagByte2                          |
| 39     | u8       | flagByte3                          |
| 40     | u32      | sourceId                           |
| 44     | skip(17) | 不明                               |
| 61     | u8       | label                              |
| 62     | skip(2)  | 不明                               |
| 64     | 32 bytes | layerName (null 終端 ASCII 固定長) |
| 96     | skip(3)  | 不明                               |
| 99     | u8       | blendingMode                       |

**時間演算:**

```
startTime = startTimeDividend / startTimeDivisor   [秒]
inPoint   = startTime + inPointDividend / inPointDivisor
outPoint  = startTime + outPointDividend / outPointDivisor
stretch(%) = stretchDividend != 0 ? (stretchDividend / 16384.0) * 100.0 : 100.0
```

in/out ポイントはバイナリ上では **startTime からの相対値** として格納されている。

**flagByte1 (offset 37) ビット:**

| ビット | マスク | フィールド        |
| ------ | ------ | ----------------- |
| 6      | `0x40` | samplingQuality   |
| 5      | `0x20` | environmentLayer  |
| 2      | `0x04` | frameBlendingType |
| 1      | `0x02` | guideLayer        |

**flagByte2 (offset 38) ビット:**

| ビット | マスク | フィールド            |
| ------ | ------ | --------------------- |
| 7      | `0x80` | nullLayer             |
| 5      | `0x20` | cameraOrPoiAutoOrient |
| 3      | `0x08` | soloEnabled           |
| 2      | `0x04` | threeDLayer           |
| 1      | `0x02` | adjustmentLayer       |
| 0      | `0x01` | autoOrientAlongPath   |

**flagByte3 (offset 39) ビット:**

| ビット | マスク | フィールド             |
| ------ | ------ | ---------------------- |
| 7      | `0x80` | collapseTransformation |
| 6      | `0x40` | shy                    |
| 5      | `0x20` | locked                 |
| 4      | `0x10` | frameBlending          |
| 3      | `0x08` | motionBlur             |
| 2      | `0x04` | effectsActive          |
| 1      | `0x02` | audioEnabled           |
| 0      | `0x01` | enabled                |

**blendingMode 値マップ:**

| 値  | モード            | 値  | モード         |
| --- | ----------------- | --- | -------------- |
| 0   | Normal            | 1   | Dissolve       |
| 2   | DancingDissolve   | 3   | Darken         |
| 4   | Add               | 5   | Multiply       |
| 6   | ColorBurn         | 7   | LinearBurn     |
| 8   | DarkerColor       | 9   | Lighten        |
| 10  | ClassicColorBurn  | 11  | Screen         |
| 12  | ColorDodge        | 13  | LinearDodge    |
| 14  | LighterColor      | 15  | Overlay        |
| 16  | SoftLight         | 17  | HardLight      |
| 18  | LinearLight       | 19  | VividLight     |
| 20  | PinLight          | 21  | HardMix        |
| 22  | ClassicColorDodge | 23  | Difference     |
| 24  | Hue               | 25  | Exclusion      |
| 26  | Subtract          | 27  | Divide         |
| 28  | Saturation        | 29  | Color          |
| 30  | Luminosity        | 32  | AlphaAdd       |
| 33  | StencilAlpha      | 34  | StencilLuma    |
| 35  | SilhouetteAlpha   | 36  | SilhouetteLuma |
| 37  | LuminescentPremul |     |                |

---

### 4.6 `tdb4` — プロパティ記述子

最小サイズ: 70 バイト

| offset | 型      | 説明                                |
| ------ | ------- | ----------------------------------- |
| 0      | skip(2) | 不明                                |
| 2      | u16     | dimensions (プロパティの次元数)     |
| 4      | skip(1) | 不明                                |
| 5      | u8      | flagByte                            |
| 57     | u8      | ctrlByte1 *(optional, length > 57)* |
| 59     | u8      | ctrlByte2 *(optional, length > 59)* |
| 68     | u8      | animated *(optional, length > 68)*  |
| 119    | u8      | exprByte *(optional, length > 119)* |

**flagByte (offset 5) ビット:**

| ビット | マスク | フィールド |
| ------ | ------ | ---------- |
| 3      | `0x08` | isSpatial  |
| 0      | `0x01` | isStatic   |

**ctrlByte1 (offset 57) ビット:**

| ビット | マスク | フィールド |
| ------ | ------ | ---------- |
| 0      | `0x01` | noValue    |

**ctrlByte2 (offset 59) ビット:**

| ビット | マスク | フィールド |
| ------ | ------ | ---------- |
| 3      | `0x08` | isVector   |
| 2      | `0x04` | isInteger  |
| 0      | `0x01` | isColor    |

**animated (offset 68):** 非ゼロのとき animated = true

**exprByte (offset 119):** ビット 0 が **0** のとき expressionEnabled = true (反転格納)

---

### 4.7 `cdat` — 静的プロパティ値

body 全体を 8 バイト単位の f64 BE 配列として解釈する。

```
valueCount = floor(length / 8)
values[i]  = f64 BE at offset i * 8
```

`tdb4.dimensions` 個だけ使用する。

---

### 4.8 `lhd3` — キーフレームリストヘッダ

最小サイズ: 9 バイト

| offset | 型      | 説明                                      |
| ------ | ------- | ----------------------------------------- |
| 0      | skip(3) | 不明                                      |
| 3      | u16     | keyframeCount                             |
| 5      | skip(2) | 不明                                      |
| 7      | u16     | keyframeSize (1 エントリあたりのバイト数) |

---

### 4.9 `ldat` — キーフレームデータ

`lhd3` の keyframeSize × keyframeCount バイトの配列。

各エントリ (keyframeSize バイト):

| offset | 型         | 説明                                |
| ------ | ---------- | ----------------------------------- |
| 0      | s32 BE     | timeRaw (timeScale 単位)            |
| 4+     | f64 BE × N | 値列 (`N = (keyframeSize - 4) / 8`) |

時刻への変換: `time = timeRaw / timeScale`

---

### 4.10 `tdsb` — プロパティグループ状態

最小サイズ: 4 バイト

| offset | 型      | 説明  |
| ------ | ------- | ----- |
| 0      | skip(2) | 不明  |
| 2      | u8      | byte1 |
| 3      | u8      | byte2 |

**byte1 (offset 2) ビット:**

| ビット | マスク | フィールド  |
| ------ | ------ | ----------- |
| 4      | `0x10` | lockedRatio |

**byte2 (offset 3) ビット:**

| ビット | マスク | フィールド          |
| ------ | ------ | ------------------- |
| 1      | `0x02` | dimensionsSeparated |
| 0      | `0x01` | enabled             |

---

### 4.11 `sspc` — フッテージソースプロパティ

最小サイズ: 60 バイト

| offset | 型       | 説明                                          |
| ------ | -------- | --------------------------------------------- |
| 0      | skip(32) | 不明                                          |
| 32     | u16      | width                                         |
| 34     | skip(2)  | 不明                                          |
| 36     | u16      | height                                        |
| 38     | u32      | durationDividend                              |
| 42     | u32      | durationDivisor                               |
| 56     | u32      | frameRateBase                                 |
| 60     | u16      | frameRateFractional *(optional, length ≥ 62)* |
| 73     | u8       | alphaModeRaw *(optional, length > 73)*        |
| 129    | u8       | loopCount *(optional, length > 129)*          |
| 136    | u32      | pixelRatioW *(optional, length ≥ 140)*        |
| 140    | u32      | pixelRatioH *(optional, length ≥ 144)*        |

```
frameRate   = frameRateBase + frameRateFractional / 65536.0
duration    = durationDividend / durationDivisor  [秒]
pixelAspect = pixelRatioW / pixelRatioH
hasAlpha    = alphaModeRaw != 3
```

---

### 4.12 `opti` — フッテージオプション

最小サイズ: 16 バイト

| offset | 型      | 説明     |
| ------ | ------- | -------- |
| 6      | char[4] | typeCode |

**typeCode 値:**

| 値     | 意味             |
| ------ | ---------------- |
| `Soli` | ソリッドカラー   |
| `Pin ` | プレースホルダー |

**typeCode = "Soli" の場合 (最小 24 バイト追加フィールド):**

| offset | 型  | 説明   |
| ------ | --- | ------ |
| 14     | u16 | width  |
| 18     | u16 | height |
| 22     | u8  | alpha  |
| 23     | u8  | red    |
| 24     | u8  | green  |
| 25     | u8  | blue   |

---

### 4.13 `alas` — ファイルパス参照

body は UTF-8 テキスト (null バイトを除去してトリム)。

- `{` から始まる場合: JSON オブジェクトとして解釈し、`fullpath` または `path` キーの文字列値を使用する。
- それ以外: body 全体がパス文字列。

---

### 4.14 `nmhd` — マーカーヘッダ

最小サイズ: 24 バイト

| offset | 型      | 説明             |
| ------ | ------- | ---------------- |
| 0      | skip(4) | 不明             |
| 4      | s32     | timeDividend     |
| 8      | u32     | timeDivisor      |
| 12     | u32     | durationDividend |
| 16     | u32     | durationDivisor  |

```
time     = timeDividend / timeDivisor      [秒]
duration = durationDividend / durationDivisor  [秒]
```

---

### 4.15 `nnhd` — プロジェクト設定ヘッダ

最小サイズ: 15 バイト

| offset | 型  | 説明                                                      |
| ------ | --- | --------------------------------------------------------- |
| 14     | u8  | expressionEngine (0=legacy, 1=ExtendScript, 2=JavaScript) |

---

### 4.16 `tdmn` — マッチネーム

body は null 終端 ASCII 文字列。末尾 null を取り除いてトリムして使用する。

特殊値 `ADBE Group End` はグループ終端マーカーであり、グループ名としては扱わない。

---

### 4.17 `Utf8` — UTF-8 文字列チャンク

body 全体が UTF-8 テキスト。null バイトは除去する。

---

### 4.18 `fnam` / `tdsn` — Utf8 プレフィックス形式文字列

エフェクト名 (`fnam`) とパラメータ表示名 (`tdsn`) はこのフォーマット:

```
[0..3]   "Utf8" (FourCC リテラル)
[4..7]   u32 BE  stringLength
[8..]    UTF-8 文字列 (stringLength バイト)
```

---

### 4.19 レンダーキュー `ldat` — キューアイテム設定

`LRdr` 直下の `list "list"` コンテナ内 `ldat` チャンク。128 バイト固定長。

| offset | 型       | 説明                                               |
| ------ | -------- | -------------------------------------------------- |
| 0      | u32 BE   | バージョン / フラグ (0x00050000 が確認済み)        |
| 4      | u32 BE   | 不明 (0x00000028 が確認済み)                       |
| 8      | u32 BE   | compId (リンク先コンポジション ID)                 |
| 12     | u32 BE   | 不明 (0x00000001)                                  |
| 16     | u32 BE   | 不明 (0x00000000)                                  |
| 20     | u32 BE   | 不明 (0x00000001)                                  |
| 24     | u32 BE   | 不明 (0x00010000)                                  |
| 28     | u32 BE   | 不明 (0x00010000)                                  |
| 32     | skip(9)  | 不明 (ゼロ)                                        |
| 41     | u8       | 出力有効フラグ (0=無効, 1=有効)                    |
| 42     | skip(5)  | 不明                                               |
| 47     | u8       | 不明 (0x01 が確認済み)                             |
| 48     | skip(4)  | 不明 (ゼロ)                                        |
| 52     | 32 bytes | 0xFF×32 (出力範囲 "全体" のセンチネル値と思われる) |
| 84     | u32 BE   | 不明 (ゼロ)                                        |
| 88     | skip(1)  | 不明                                               |
| 89     | u8       | 不明 (0x01 が確認済み)                             |
| 90     | skip(38) | 不明 (ゼロ)                                        |

> **offset 41**: ビデオ/オーディオ出力が一括で有効 (1) / 無効 (0) のとき変化することを確認。
> offset 52..83 の 32 バイト 0xFF は「出力範囲 = コンポジション全体」のときに現れる。範囲を限定した場合の値は未確認。

---

### 4.20 `Roou` — 出力モジュールフォーマット設定

body は固定 154 バイト。出力フォーマット / 映像コーデック / 音声設定を格納する。

| offset | 型       | 説明                                                          |
| ------ | -------- | ------------------------------------------------------------- |
| 0      | char[4]  | **format FourCC** (例: `"FXTC"`) — パーサーが読む値           |
| 4      | char[4]  | セカンダリコーデック識別子 (例: `"CTXF"`)                     |
| 8      | bytes[4] | コーデック版フラグ (例: `0F 89 16 02`)                        |
| 12     | u32 BE   | コーデックフラグ (例: `0x80000000`)                           |
| 16     | skip(4)  | 不明 (ゼロ)                                                   |
| 20     | u32 BE   | 不明 (`0xFFFFFFFF` が確認済み)                                |
| 24     | u16 BE   | 不明 (`0x0100` が確認済み)                                    |
| 26     | char[4]  | **映像コーデック FourCC** (例: `"H264"`)                      |
| 30     | skip(6)  | 不明 (ゼロ)                                                   |
| 36     | u16 BE   | **映像幅** (ピクセル、例: 1920)                               |
| 38     | u16 BE   | 不明 (0)                                                      |
| 40     | u16 BE   | **映像高** (ピクセル、例: 1080)                               |
| 42     | skip(38) | 不明 (ゼロ)                                                   |
| 80     | u16 BE   | 不明 (`0x0001`)                                               |
| 82     | char[4]  | フィールドオーダーマーカー `"FIEL"`                           |
| 86     | u8       | フィールドオーダー (0=プログレッシブ)                         |
| 87     | u8       | 不明 (`0x01`)                                                 |
| 88     | skip(12) | 不明 (ゼロ)                                                   |
| 100    | f64 BE   | **音声サンプルレート** (-1.0 = 音声なし, 48000.0 = 48 kHz 等) |
| 108    | u16 BE   | **音声チャンネル数** (0 = 音声なし, 2 = ステレオ)             |
| 110    | u16 BE   | **音声サンプルサイズ** (0 = 音声なし, 2 = 16-bit)             |
| 112    | u16 BE   | 不明 (音声有効時 2、無効時 0)                                 |
| 114    | skip(40) | 不明 (ゼロ)                                                   |

**音声無効時 (offset 100..115):**

```
BF F0 00 00 00 00 00 00   FF FF FF FF 00 00 00 00
= -1.0 (f64)              = 0xFFFFFFFF (センチネル)
```

**音声有効時 (offset 100..115):**

```
40 E7 70 00 00 00 00 00   00 02 00 02 00 02 00 00
= 48000.0 Hz (f64)        ch=2, sample_size=2, ???=2
```

---

### 4.21 `Ropt` — 出力モジュールコーデック設定 (XMP 埋め込み)

`Ropt` の body は可変長。先頭 34 バイトは構造化ヘッダ、残りは XMP メタデータ (UTF-8 XML)。

| offset | 型      | 説明                                                       |
| ------ | ------- | ---------------------------------------------------------- |
| 0      | char[4] | コーデック識別子 (例: `"H264"`)                            |
| 4      | u8      | コーデックサブバージョン A (例: `0x04`)                    |
| 5      | u8      | コーデックサブバージョン B (例: `0x10`)                    |
| 6      | skip(2) | 不明 (ゼロ)                                                |
| 8      | u16 BE  | **Ropt body 全体サイズ** (自己参照; = chunk length と同値) |
| 10     | skip(8) | 不明 (ゼロ)                                                |
| 18     | char[4] | コーデック識別子 (繰り返し、例: `"H264"`)                  |
| 22     | char[4] | コーデックニックネーム (例: `"NICK"`)                      |
| 26     | char[4] | コンテナ FourCC (例: `"avc1"`)                             |
| 30     | skip(2) | 不明 (ゼロ)                                                |
| 32     | u16 BE  | **XMP データ長** (= 全体サイズ - 36)                       |
| 34     | UTF-8   | **XMP メタデータ** (`<?xml ...` から始まる XML 文書)       |

**サイズの関係式:**

```
body_total_size = u16 at offset 8
xmp_content_size = u16 at offset 32
xmp_content_size = body_total_size - 36   (常に 36 バイト差)
```

音声設定が変化すると XMP の内容が変わり、これら 2 つのサイズフィールドが連動して更新される。

---

## 5. プロパティシステム

### グループ化ルール

`tdgp` コンテナ内のチャンク列は `tdmn` チャンクによってグループ化される:

1. `tdmn` が出現したら新しいグループ開始。名前 = `tdmn` の body。
2. 以降のチャンク (`tdmn` でないもの) が現在グループのメンバー。
3. `tdmn "ADBE Group End"` はグループ終端マーカー。
4. 次の `tdmn` が出現したら前グループを確定して新グループ開始。

### プロパティデータの所在

静的プロパティ:
- `tdb4` (記述子) + `cdat` (f64 配列値) が同じグループ内に直接存在。

アニメーションプロパティ:
- `tdb4.animated = true`
- キーフレームは `list "list"` コンテナ内の `lhd3` + `ldat` ペア。
- 分離次元の場合は `tdbs "tdbs"` コンテナ内に同構造で格納。

式:
- `tdb4.expressionEnabled = true`
- 式テキストはグループ内の `Utf8` チャンク。

### 主要 matchName 一覧

| matchName                         | 用途                 |
| --------------------------------- | -------------------- |
| `ADBE Transform Group`            | Transform グループ   |
| `ADBE Anchor Point`               | アンカーポイント     |
| `ADBE Position`                   | Position             |
| `ADBE Position_0` / `_1` / `_2`   | 分離次元 Position    |
| `ADBE Scale`                      | スケール             |
| `ADBE Rotate Z`                   | 回転                 |
| `ADBE Rotate X` / `ADBE Rotate Y` | 3D 回転              |
| `ADBE Orientation`                | 3D 方向              |
| `ADBE Opacity`                    | 不透明度             |
| `ADBE Effect Parade`              | エフェクト列         |
| `ADBE Text Properties`            | テキストプロパティ   |
| `ADBE Root Vectors Group`         | シェイプコンテンツ   |
| `ADBE Camera Options Group`       | カメラオプション     |
| `ADBE Light Options Group`        | ライトオプション     |
| `ADBE Layer Parent`               | 親レイヤー参照       |
| `ADBE Group End`                  | グループ終端マーカー |

---

## 6. FourCC 一覧

| FourCC       | 値     | 用途                                                      |
| ------------ | ------ | --------------------------------------------------------- |
| `RIFX`       | `RIFX` | ファイルシグネチャ                                        |
| `EGG`        | `Egg!` | AEP フォーマット識別子                                    |
| `LIST`       | `LIST` | コンテナ (大文字)                                         |
| `FOLD`       | `Fold` | コンテナ (ルートフォルダ用)                               |
| `LIST_LOWER` | `list` | コンテナ (小文字、キーフレームリスト等)                   |
| `HEAD`       | `head` | プロジェクトヘッダ                                        |
| `NNHD`       | `nnhd` | プロジェクト設定                                          |
| `ITEM`       | `Item` | アイテムコンテナ                                          |
| `IDTA`       | `idta` | アイテムデータ                                            |
| `CDTA`       | `cdta` | コンポジションデータ                                      |
| `CDRP`       | `cdrp` | ドロップフレームフラグ                                    |
| `LAYR`       | `Layr` | レイヤーコンテナ                                          |
| `LDTA`       | `ldta` | レイヤーデータ                                            |
| `TDGP`       | `tdgp` | プロパティグループコンテナ                                |
| `TDBS`       | `tdbs` | プロパティサブコンテナ (分離次元等)                       |
| `TDMN`       | `tdmn` | マッチネーム                                              |
| `TDSN`       | `tdsn` | カスタム表示名                                            |
| `TDSB`       | `tdsb` | グループ状態                                              |
| `TDB4`       | `tdb4` | プロパティ記述子                                          |
| `CDAT`       | `cdat` | 静的プロパティ値                                          |
| `LHD3`       | `lhd3` | キーフレームヘッダ                                        |
| `LDAT`       | `ldat` | キーフレームデータ                                        |
| `UTF8`       | `Utf8` | UTF-8 文字列                                              |
| `SSPC`       | `sspc` | フッテージソースプロパティ                                |
| `OPTI`       | `opti` | フッテージオプション                                      |
| `ALAS`       | `alas` | ファイルパス参照                                          |
| `ALS2`       | `Als2` | 出力フォルダパス参照コンテナ                              |
| `FNAM`       | `fnam` | エフェクト表示名                                          |
| `NMHD`       | `NmHd` | マーカーヘッダ                                            |
| `SFDR`       | `Sfdr` | サブフォルダコンテナ                                      |
| `LRDR`       | `LRdr` | レンダーキューコンテナ                                    |
| `LITM`       | `LItm` | レンダーキューアイテムコンテナ                            |
| `LOM`        | `LOm ` | 出力モジュールコンテナ                                    |
| `ROOU`       | `Roou` | 出力モジュール フォーマット / 映像 / 音声設定 (154 bytes) |
| `ROPT`       | `Ropt` | 出力モジュール コーデック設定 + 埋め込み XMP              |
| `RHED`       | `Rhed` | (レンダーキュー関連、未詳)                                |
| `ROUT`       | `Rout` | (レンダーキュー関連、未詳)                                |
| `HDRM`       | `hdrm` | (未詳)                                                    |
| `CDRP`       | `cdrp` | ドロップフレームフラグ                                    |

# Render Queue

`Queue-0.aep` … `Queue-3.aep`（同一 Comp に RQ アイテムを 0〜3 個積んだ差分サンプル, AE 26.3.0）から確定した構造。

サイズ増分はほぼ **1 アイテムあたり ~97 KB**（うち `Ropt` 内 PremiereData XML が ~93 KB）。

---

## 階層（重要）

`LRdr` 直下は **list+LItm のペアを N 回繰り返すのではない**。  
**Render Settings 用 `list` が 1 つ**と、**全アイテムを内包する `LItm` が 1 つ**。

```
LIST "LRdr"
├── Rhed                         (20 bytes)  キューヘッダ
├── Rout                         (4 + 20×N)  ステータステーブル
├── LIST "list"                  Render Settings テーブル（全アイテム分）
│   ├── lhd3                     (52 bytes)  件数 / ストライド
│   └── ldat                     (2246×N)    アイテム毎の Render Settings
├── LIST "LItm"                  全キューアイテムのコンテナ（常に 1 つ）
│   └── × N:
│       ├── LIST "list"          Output Module 設定
│       │   ├── lhd3             (52 bytes)
│       │   └── ldat             (128 bytes) video/audio/crop 等
│       └── LIST "LOm "          出力モジュール（通常 1 個/アイテム）
│           ├── Roou             (154 bytes) フォーマット / 映像 / 音声
│           ├── Ropt             (可変, ~93KB) コーデック + PremiereData XML
│           ├── hdrm             (1 byte)
│           ├── Utf8             "{}"
│           ├── Utf8             出力モジュール名
│           └── Utf8             出力ファイルテンプレート（空可）
│               └── [任意] LIST "Als2" > alas   出力フォルダ JSON
└── LIST "LsIf"
    └── ARsi                     (1872 bytes, 本サンプルでは不変)
```

| サンプル   | N | ファイルサイズ | Rout | outer ldat | LItm 内ペア |
| ---------- | - | -------------- | ---- | ---------- | ----------- |
| Queue-0    | 0 | 62,789         | 4    | なし       | 0           |
| Queue-1    | 1 | 160,269        | 24   | 2,246      | 1           |
| Queue-2    | 2 | 257,286        | 44   | 4,492      | 2           |
| Queue-3    | 3 | 354,303        | 64   | 6,738      | 3           |

---

## Rhed

固定 20 bytes。

| Offset | Size | Type | 実測 (N≥1)     | 実測 (N=0)   | Description        |
| ------ | ---- | ---- | -------------- | ------------ | ------------------ |
| 0      | 2    | u16  | `1`            | `1`          | バージョン系       |
| 2      | 2    | u16  | `2`            | `2`          | バージョン系       |
| 4      | 8    | —    | `0`            | `0`          | 予約               |
| 12     | 2    | u16  | `316` (0x013c) | `72` (0x48)  | 不明（サイズ連動?）|
| 14     | 2    | u16  | `1916` (0x077c)| `95` (0x5f)  | 不明（サイズ連動?）|
| 16     | 4    | u32  | `1`            | `1`          | 不明               |

---

## Rout

```
[0..3]   u32 BE   wordCount = 5 × N     （後続 u32 の個数。アイテム数ではない）
[4..]    20 × N   Entry[]
```

### Entry (20 bytes = 5 × u32)

本サンプルでは中身はほぼ定数。**先頭 1 バイトだけ**が変化する。

```
非末尾: 00 00 00 11  80 00 00 11  a0 00 00 7b  80 00 00 11  a0 00 00 88
末尾:   40 00 00 11  80 00 00 11  a0 00 00 7b  80 00 00 11  a0 00 00 88
```

| Offset | Size | Description                                      |
| ------ | ---- | ------------------------------------------------ |
| 0      | 1    | フラグ。**末尾アイテムのみ `0x40`**, 他は `0x00` |
| 1..19  | 19   | 本サンプルでは全エントリ同一                     |

`Queue-0`: body = `00 00 00 00`（N=0）。

---

## Outer `LIST "list"` — Render Settings

### lhd3 (52 bytes)

キーフレーム用 `lhd3` とは別レイアウト。マジック `0x00D00BEE`。

| Offset | Type | N=0 | N=1 | N=2 | N=3 | Description          |
| ------ | ---- | --- | --- | --- | --- | -------------------- |
| 0      | u32  | `0xD00BEE` | 同左 | 同左 | 同左 | マジック             |
| 4      | u32  | 0   | 0   | 0   | 0   |                      |
| 8      | u32  | 0   | 1   | 2   | 3   | **アイテム数 N**     |
| 12     | u32  | 1   | 1   | 2   | 3   | N（空でも 1 の場合あり） |
| 16     | u32  | `0x8C6` | 同左 | 同左 | 同左 | **レコードサイズ = 2246** |
| 20     | u32  | 1   | 1   | 1   | 1   |                      |
| 24     | u32  | 1   | 1   | 2   | 3   | N 連動               |
| 28     | u32  | 1   | 1   | 2   | 3   | N 連動               |
| 32..51 | —    | 0   | 0   | 0   | 0   |                      |

N=0 のとき `ldat` チャンク自体が無い。

### ldat — レコード 2246 bytes × N

ストライドは常に **2246 (`0x8C6`)**。同一設定で積んだアイテム同士はほぼ同一で、末尾付近の ID っぽいフィールドだけが異なる。

| Offset | Size | Type        | 実測例              | Description                            |
| ------ | ---- | ----------- | ------------------- | -------------------------------------- |
| 0      | 4    | u32         | `0x00010000`        | バージョン / フラグ                    |
| 8      | 4    | u32         | `1`                 | **compId**（リンク先 Composition）     |
| 16     | 2    | u16         | `3`                 | RQ アイテムではほぼ常に 3。**Time Span 種別ではない**（Custom でも 3 のまま） |
| 20     | 24   | A_Time×3    | 0… / custom 値      | **Custom 時間** start@20 / **duration@28** / duration@36（※ end ではない） |
| 44     | 2    | u16         | `30`                | **フレームレート**（Comp の fps と一致 / A_Time scale ヒント）|
| 56     | 2    | u16         | `2`                 | **Quality**（下記）                    |
| 58     | 2    | u16         | `1`                 | **Resolution X**                       |
| 60     | 2    | u16         | `1`                 | **Resolution Y**                       |
| 90     | ~    | CString     | `"Best Settings"`   | **Render Settings プリセット名**       |
| 2141   | 1    | u8          | `0` / `1`           | **Custom フラグ**（Custom 時 `1`）     |
| 2149   | 1    | u8          | `1` / `2`           | **Time Span 種別**（1=Work Area, 2=Custom, 0=Length of Comp?） |
| 2224   | 4    | u32         | `0x00020000` 等     | アイテム固有 ID っぽい値（要追加検証） |

#### Quality

| 値 | 意味             |
| -- | ---------------- |
| 0  | Wireframe        |
| 1  | Draft            |
| 2  | Best             |
| 3  | Current Settings |

#### Resolution

| (x, y) | 意味   |
| ------ | ------ |
| (1, 1) | Full   |
| (2, 2) | Half   |
| (3, 3) | Third  |
| (4, 4) | Quarter|

> **注意 (aepjs)**: 旧ドキュメントは outer `ldat` を 128 bytes 固定と誤記していた。  
> `compId` / `quality` / `resolution` / プリセット名は **この 2246-byte レコード**側。

---

## `LIST "LItm"` — キューアイテム本体

1 つの `LItm` の中に `(LIST "list", LIST "LOm ")` を **N 回**並べる。

### Inner `LIST "list"` > ldat (128 bytes)

Output Module 側の video / audio / crop 設定。  
本サンプルでは 3 アイテムとも **バイナリ完全一致**（同一 OM 設定の複製）。

| Offset | Size | Type    | 実測 | Description                                      |
| ------ | ---- | ------- | ---- | ------------------------------------------------ |
| 0      | 4    | u32     | `0x00050000` | バージョンタグ                            |
| 4      | 4    | u32     | `8`  | 不明                                             |
| 8      | 4    | u32     | `0`  | （compId ではない）                              |
| 12     | 4    | u32     | `0x28` or `0x38` | **Use ROI**: `0x38`=on, `0x28`=off     |
| 23     | 1    | u8      | `1`  | **Video Output** enabled                         |
| 35     | 1    | u8      | `0`  | **Resize** enabled                               |
| 39     | 1    | u8      | `0`  | **Crop** enabled                                 |
| 40     | 2    | u16     | —    | Crop Top（crop off 時は未定義値のことあり）      |
| 42     | 2    | u16     | —    | Crop Left                                        |
| 44     | 2    | u16     | —    | Crop Bottom                                      |
| 46     | 2    | u16     | —    | Crop Right                                       |
| 49     | 1    | u8      | `0`  | **Audio Output On**                              |
| 50     | 1    | u8      | `0`  | **Audio Output Auto**                            |
| 56..87 | 32   | bytes   | `0xFF×32` | 不明（OM 側。Time Span ではない）              |

> **注意**: Time Span / Custom 開始・尺は **outer Render Settings ldat**（種別 `@2149` / 時間 `@20`）側。  
> `u16 @16` は種別ではない（Work Area / Custom とも `3`）。  
> 旧ドキュメント・実装は `@16` や inner `@56` を誤認していた。

AST: `timeSpanType` / `timeSpanStart` / `timeSpanDuration`（秒）は outer から読む。

#### Outer Custom 時間ブロック (@20, 24 bytes)

`A_Time = { s32 value, u32 scale }`, 秒 = value/scale。非 Custom 時は全 0。

| Offset | 内容 |
| ------ | ---- |
| 20     | start A_Time |
| 28     | **duration** A_Time（end = start+duration ではない。Queue-Custom 実測） |
| 36     | duration A_Time（@28 と同じ値） |

UI の End 表示は最終フレーム時刻（≈ `start + duration − 1/fps`）。  
誤って `@28` に `start+duration` を書くと End が 1 秒ずれる（例: 04:29 ではなく 03:29）。

#### Time Span 種別 (@2149)

Queue-1（Work Area）vs Queue-Custom の outer 差分は **8 バイトのみ**:

| Offset | Work Area | Custom | 意味 |
| ------ | --------- | ------ | ---- |
| 20..43 | 0 | A_Time×3 | 開始 / 終了 / 尺 |
| 2141   | 0 | 1 | Custom フラグ |
| 2149   | 1 | 2 | 種別 |

---

## `LIST "LOm "` — 出力モジュール

### 子チャンク順（本サンプル）

1. `Roou` (154)
2. `Ropt` (可変)
3. `hdrm` (1) — 値 `0x01`
4. `Utf8` `"{}"`
5. `Utf8` モジュール名（例: `H.264 - Match Render Settings - 15 Mbps`）
6. `Utf8` ファイルテンプレート（空文字可）
7. （任意）`LIST "Als2"` → `alas` JSON `{ "fullpath": "..." }`

> aepjs は Utf8 が先頭にある前提で name を読んでいるが、この並びでは **Roou/Ropt が先**。  
> `filter` で FourCC を拾う実装なら順序非依存で問題ない。

### Roou (154 bytes)

| Offset | Size | Type    | 実測例     | Description                |
| ------ | ---- | ------- | ---------- | -------------------------- |
| 0      | 4    | FourCC  | `FXTC`     | フォーマット               |
| 4      | 4    | FourCC  | `FXTC`     | セカンダリ                 |
| 26     | 4    | FourCC  | `H264`     | 映像コーデック             |
| 36     | 2    | u16     | `1920`     | 幅                         |
| 40     | 2    | u16     | `1080`     | 高さ                       |
| 82     | 4    | char[4] | `FIEL`     | フィールドマーカー         |
| 100    | 8    | f64     | `48000.0`  | 音声サンプルレート（-1=無）|
| 108    | 2    | u16     | `2`        | チャンネル                 |
| 110    | 2    | u16     | `2`        | サンプルバイト数           |

`FIEL+31` にもチャンネル値が載る（従来ドキュメント通り）。

### Ropt (可変)

| Offset | Size | Type   | 実測例   | Description                          |
| ------ | ---- | ------ | -------- | ------------------------------------ |
| 0      | 4    | FourCC | `H264`   | コーデック ID                        |
| 8      | 2    | u16    | body 長  | 自己参照サイズ                       |
| 18     | 4    | FourCC | `H264`   | 再掲                                 |
| 22     | 4    | char[4]| `NICK`   |                                      |
| 26     | 4    | FourCC | `avc1`   | コンテナ                             |
| 32     | 2    | u16    | XMP 長   | `bodySize - 36`                      |
| 34     | —    | UTF-8  | XML      | **PremiereData**（MediaCore 出力設定）|

本サンプルの Ropt ≈ **93,185 bytes**。アイテム追加コストの大半。

---

## `LIST "LsIf"` / `ARsi`

本 4 ファイルでは `ARsi` = 1872 bytes で **完全一致**。キュー件数に非依存。用途未詳。

---

## aepjs パーサとの差分（既知の誤り）

現行 `parseRenderQueue` は次を前提にしている:

```
LRdr 直下: (list, LItm) ペア × N
```

実ファイルは:

```
LRdr 直下: Rhed, Rout, list×1, LItm×1, LsIf
LItm 内:   (list, LOm) ペア × N
```

このため Queue-2/3 では **アイテム N 個が「1 アイテム + OM が N 個」に潰れる**。

正しい読み方:

1. `Rout.wordCount / 5` または outer `lhd3` の N で件数を得る
2. outer `ldat` を 2246 バイト stride で分割 → `compId` / quality / res / プリセット名
3. `LItm` 内の `(list, LOm)` ペアを同じ index で対応付ける
4. inner `ldat` (128) → video/audio/crop
5. `LOm` → Roou / Ropt / Utf8 名

---

## サンプル条件

- Composition: `Comp 1` (id=1), 1920×1080, 30 fps, 10 sec
- Render Settings: `Best Settings` (quality=Best, full res)
- Output Module: `H.264 - Match Render Settings - 15 Mbps` (`FXTC` / `H264` / `avc1`)
- 出力パス未設定（`Als2` なし, テンプレート空）
- AE 26.3.0 / fileRevision 27
